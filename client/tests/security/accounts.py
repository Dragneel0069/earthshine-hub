"""Functional checks against the disposable local stack. No external URLs accepted."""

import html, json, os, re, secrets, subprocess, time
from http.client import HTTPConnection
from urllib.parse import urlsplit, parse_qs
from uuid import UUID, uuid4

UI = "http://127.0.0.1:58420"
API = "http://127.0.0.1:58421"


def request(
    path,
    token=None,
    body=None,
    method=None,
    status=(200, 201, 204),
    port=58421,
    headers=None,
):
    h = {"Content-Type": "application/json", **(headers or {})}
    if token:
        h["Authorization"] = "Bearer " + token
    c = HTTPConnection("127.0.0.1", port, timeout=12)
    c.request(
        method or ("POST" if body is not None else "GET"),
        path,
        json.dumps(body) if body is not None else None,
        h,
    )
    r = c.getresponse()
    data = r.read()
    c.close()
    if r.status not in status:
        raise AssertionError(
            (
                method,
                path.split("?")[0],
                r.status,
                data[:220] if path.startswith("/rest/") else "Unexpected response",
            )
        )
    if r.status in (302, 303):
        return r.getheader("Location")
    if data:
        return json.loads(data)


def mail(email, kind="signup"):
    for _ in range(50):
        messages = request("/api/v1/messages", port=58425)["messages"]
        for m in messages:
            if m["To"][0]["Address"].lower() != email.lower():
                continue
            doc = request("/api/v1/message/" + m["ID"], port=58425)
            link = re.search('href="([^"]*verify[^"]+)"', doc["HTML"])
            if link:
                u = html.unescape(link[1])
                assert u.startswith(API + "/auth/v1/verify?")
                if ("type=" + kind) in u:
                    return u
        time.sleep(0.2)
    raise AssertionError("Confirmation or recovery email not received")


def signup(label):
    email = label + secrets.token_hex(4) + "@example.test"
    password = secrets.token_urlsafe(18) + "@42"
    result = request(
        "/auth/v1/signup",
        body={"email": email, "password": password, "data": {"first_name": label}},
    )
    if "access_token" not in result:
        assert request(mail(email)[len(API) :], status=(302, 303)).startswith(UI)
    user = request(
        "/auth/v1/token?grant_type=password",
        body={"email": email, "password": password},
    )
    assert request("/rest/v1/rpc/workspace_session", user["access_token"], {}) is False
    request(
        "/rest/v1/organizations",
        user["access_token"],
        {"name": "Pending"},
        status=(403,),
    )
    request("/auth/v1/otp", body={"email": email, "create_user": False})
    dest = request(mail(email, "magiclink")[len(API) :], status=(302, 303))
    assert dest.startswith(UI)
    verified = parse_qs(urlsplit(dest).fragment)["access_token"][0]
    assert request("/rest/v1/rpc/workspace_session", verified, {}) is True
    return email, user["user"]["id"], verified


def rpc(t, name, body, **kw):
    return request("/rest/v1/rpc/team_" + name, t, body, **kw)


def activate_fixture(*, org_id=None, owner_email=None):
    project = os.environ["ZG_TEST_PROJECT"]
    assert re.fullmatch(r"zg-test-[0-9a-f]{12}", project)
    if org_id:
        find_org = "select id from public.organizations where id = '" + str(UUID(org_id)) + "'"
    else:
        assert re.fullmatch(r"[a-z0-9]+@example.test", owner_email)
        find_org = ("select m.org_id from public.organization_members m join auth.users u "
                    "on u.id=m.user_id where m.org_role='admin' and u.email='" + owner_email + "'")
    subprocess.run(
        ["docker", "compose", "-f", "tests/security/compose.yml", "-p", project,
         "exec", "-T", "pg", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1"],
        input=("insert into zg_private.subscription_access (org, paid_until, payment_reference) "
               "select id, now()+interval '1 day', 'test-fixture' from (" + find_org + ") as fixture(id);"),
        text=True, check=True,
    )


def create(t, name):
    request("/rest/v1/organizations", t, {"name": name})
    orgs = request(
        "/rest/v1/organization_members?select=*,organizations!inner(id,name,is_active)",
        t,
    )
    assert (
        len(orgs) == 1
        and orgs[0]["org_role"] == "admin"
        and orgs[0]["organizations"]["name"] == name
    )
    org = orgs[0]["org_id"]
    assert request("/rest/v1/rpc/zg_workspace", t, {"op": "plan", "o": org})["state"] == "expired"
    request("/rest/v1/emissions_records", t, record(orgs[0]["user_id"], org), status=(403,))
    rpc(t, "invite", {"workspace": org, "recipient": "invite@example.test", "access_role": "viewer"}, status=(403,))
    activate_fixture(org_id=org)
    return org


def record(uid, org):
    return dict(
        id=str(uuid4()),
        org_id=org,
        created_by=uid,
        category="Electricity",
        sub_category="grid",
        source="Grid electricity",
        scope=2,
        activity_data=1000,
        activity_unit="kWh",
        emission_factor=0.675,
        emission_factor_source="CEA",
        reporting_period_start="2026-02-01",
        reporting_period_end="2026-02-01",
        reporting_year=2025,
        co2e_kg=675,
        status="draft",
    )


def run():
    denied = (401, 403)
    accounts = "/rest/v1/profiles"
    activities = "/rest/v1/emissions_records"
    email, uid, a = signup("owner")
    peer, pid, b = signup("member")
    _, cid, c = signup("other")
    print("PASS local delivery, signup, confirmation and sign-in for three accounts")
    estimates = "/rest/v1/rpc/zg_free_estimate"
    request(estimates, body={}, status=(*denied, 404))
    assert request(estimates, a, {}) == {"used": False}
    first = request(estimates, a, {"p_kwh": 1000})
    assert first["used"] and first["kg"] == 675
    assert request(estimates, a, {"p_kwh": 2000}) == first
    assert request(estimates, a, {}) == first
    assert request(estimates, b, {}) == {"used": False}
    print("PASS first free calculation is saved and isolated")
    x = create(a, "Coastal Energy")
    y = create(c, "Other Co")
    assert x != y
    assert [r["id"] for r in request(accounts, a)] == [uid]
    request(accounts + "?id=eq." + uid, a, {"full_name": "Owner"}, "PATCH")
    request(
        accounts + "?id=eq." + uid, a, {"platform_role": "auditor"}, "PATCH", denied
    )
    request(accounts + "?id=eq." + uid, a, {"is_verified": True}, "PATCH", denied)
    request(activities, status=denied)
    assert request("/rest/v1/organizations?select=id,name", b) == []
    assert request("/rest/v1/organizations?select=id,name&id=eq." + x, c) == []
    print(
        "PASS owner setup, private profiles, restricted role fields, separate organizations"
    )
    sample = record(uid, x)
    request(activities, a, {**sample, "co2e_kg": 0, "reporting_year": 2026})
    rows = request(activities, a)
    assert (
        len(rows) == 1
        and rows[0]["co2e_kg"] == 675
        and rows[0]["reporting_year"] == 2025
    )
    assert request(activities, c) == []
    request(activities, c, record(cid, x), status=denied)
    request(activities, a, {**record(uid, x), "status": "approved"}, status=denied)
    request(activities, a, {**record(uid, x), "activity_data": -1}, status=(400,))
    request(
        activities,
        a,
        [record(uid, x), {**record(uid, x), "emission_factor": -1}],
        status=(400,),
    )
    assert len(request(activities, a)) == 1
    draft = activities + "?id=eq." + sample["id"]
    request(draft, a, {"org_id": y}, "PATCH", denied)
    request(draft, a, {"status": "approved"}, "PATCH", denied)
    request(draft, a, {"created_by": pid}, "PATCH", denied)
    print(
        "PASS draft identity, calculation, year, batch atomicity and tenant isolation"
    )
    team = {"workspace": x}
    issue = {**team, "recipient": peer, "access_role": "viewer"}
    rpc(c, "invite", issue, status=denied)

    def join(code, token=b, status=(200,)):
        return rpc(token, "join", {"ticket": code}, status=status)

    ticket = rpc(a, "invite", issue)
    join(ticket, c, denied)
    pending = next(r for r in rpc(a, "list", team) if r["pending"])
    rpc(a, "change", {**team, "target": pending["id"], "action": "cancel"})
    join(ticket, status=denied)
    obsolete = rpc(a, "invite", issue)
    ticket = rpc(a, "invite", issue)
    join(obsolete, status=denied)
    assert join(ticket) == x
    join(ticket, status=denied)
    member = next(r for r in rpc(a, "list", team) if r["email"] == peer)

    def change(action, who=a, status=(204, 200)):
        rpc(
            who,
            "change",
            {**team, "target": member["id"], "action": action},
            status=status,
        )

    owner_member = next(r for r in rpc(a, "list", team) if r["role"] == "admin")
    rpc(
        a,
        "change",
        {**team, "target": owner_member["id"], "action": "revoke"},
        status=denied,
    )
    rpc(
        a,
        "change",
        {"workspace": y, "target": member["id"], "action": "editor"},
        status=denied,
    )
    change("editor", b, denied)
    rpc(b, "list", team, status=denied)
    assert len(request(activities, b)) == 1
    request(activities, b, record(pid, x), status=denied)
    assert (
        request(
            draft,
            b,
            {"notes": "Viewer"},
            "PATCH",
            headers={"Prefer": "return=representation"},
        )
        == []
    )
    print(
        "PASS email binding, cancellation, single use, role restrictions and viewer access"
    )
    change("editor")
    own = record(pid, x)
    request(activities, b, own)
    edit = activities + "?id=eq." + own["id"]
    request(edit, b, {"activity_data": 2000}, "PATCH")
    assert request(edit, b)[0]["co2e_kg"] == 1350
    request(edit, b, method="DELETE")
    assert {
        r["action"] for r in request("/rest/v1/ledger?entity_id=eq." + own["id"], a)
    } == {"created", "updated", "deleted"}
    assert request("/rest/v1/ledger", b) == []
    change("viewer")
    request(activities, b, record(pid, x), status=denied)
    assert (
        request(
            "/rest/v1/rpc/has_permission",
            b,
            {"_user_id": pid, "_org_id": x, "_permission": "can_generate_reports"},
        )
        is False
    )
    change("revoke")
    assert (
        request(activities, b) == []
        and request("/rest/v1/organization_members", b) == []
    )
    request(activities, b, record(pid, x), status=denied)
    print("PASS editor add/edit/delete, scoped audit and immediate revocation")
    # Rejoining one team must not confer rights on another.
    assert join(rpc(a, "invite", issue)) == x
    assert (
        join(
            rpc(
                c,
                "invite",
                {"workspace": y, "recipient": peer, "access_role": "editor"},
            )
        )
        == y
    )
    assert len(request("/rest/v1/organization_members", b)) == 2
    request(activities, b, record(pid, x), status=denied)
    request(activities, b, record(pid, y))
    assert len(request(activities + "?org_id=eq." + y, a)) == 0
    assert len(request(activities + "?org_id=eq." + x, c)) == 0
    assert len(request(activities + "?org_id=eq." + x, b)) == 1
    assert len(request(activities + "?org_id=eq." + y, b)) == 1
    change("revoke")
    assert [r["org_id"] for r in request(activities, b)] == [y]
    print(
        "PASS rejoining, two roles in two organizations, scoped role downgrade and revocation"
    )
    def batch(token, invitations, status=(200,)):
        return request(
            "/rest/v1/rpc/create_supplier_requests",
            token,
            {"org": x, "fy": 2025, "invitations": invitations},
            status=status,
        )

    supplier = {"email": "supplier@example.test", "firm": "Example Parts", "topic": "April parts"}
    request_path = "/rest/v1/rpc/report_workspace"
    load = {"task": "load", "args": {"org": x, "year": 2025}}
    batch(b, [supplier], status=denied)
    batch(None, [supplier], status=denied)
    batch(a, [{**supplier, "email": email}], status=denied)
    before = request(request_path, a, load)["requests"]
    batch(a, [supplier, {**supplier, "email": "invalid"}], status=(400,))
    assert request(request_path, a, load)["requests"] == before
    assert batch(a, [supplier, supplier]) == {"created": 1, "skipped": 1}
    assert batch(a, [supplier]) == {"created": 0, "skipped": 1}
    assert len(request(request_path, a, load)["requests"]) == len(before) + 1
    print("PASS supplier batch authorization, atomic rollback and repeat upload")
    request("/auth/v1/logout", a, method="POST")
    assert request(activities, a) == [] and request(accounts, a) == []
    print("PASS signed-out session loses data access")


if __name__ == "__main__":
    run()
