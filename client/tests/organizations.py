"""Run against a local production build using the preview port as the argument."""

import shutil
from playwright.sync_api import sync_playwright, expect
import sys, time, urllib.parse as url

with sync_playwright() as p:
    expect.set_options(timeout=30000)
    b = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = b.new_page(service_workers="block")
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    user = {
        "id": "user-a",
        "aud": "authenticated",
        "role": "authenticated",
        "email": "zerograph.in@gmail.com",
        "app_metadata": {},
        "user_metadata": {},
        "created_at": "2026-01-01T00:00:00.000Z",
    }
    orgs = [
        {
            "user_id": user["id"],
            "org_id": o,
            "organizations": {"id": o, "name": o, "is_active": True},
            "org_role": "editor" if o == "Ocean" else "viewer",
            "accepted_at": "2025-01-01",
            "is_active": True,
            "permissions": ["can_view_emissions"]
            + (["can_edit_emissions", "can_generate_reports"] if o == "Ocean" else []),
        }
        for o in ["Ocean", "River"]
    ]
    data = {
        o: [
            {
                "id": o + "-0",
                "org_id": o,
                "category": "Fuel combustion",
                "source": "Diesel",
                "scope": 1,
                "activity_data": n,
                "activity_unit": "L",
                "emission_factor": 2.6,
                "emission_factor_source": "Custom",
                "co2e_kg": 2.6 * n,
                "reporting_period_start": "2025-10-24",
                "reporting_period_end": "2025-10-24",
                "status": "approved",
            }
        ]
        for o, n in [("Ocean", 5000), ("River", 1000)]
    }

    # UI contract only. Server authorization is exercised in security/contract.sql.
    actions = []
    office = dict(
        stats=dict(
            users=1,
            organizations=1,
            active=1,
            mrr=2999,
            ended=0,
            attention=0,
            refunds=0,
            issued=0,
            published=0,
            statements=0,
            leads=0,
            won=0,
        ),
        traffic={"home": 3},
        accounts=[
            dict(
                name="Orchid",
                members=1,
                created_at="2026-12-01",
                plan={"state": "active", "until": "2027-01-01"},
            )
        ],
        subscriptions=[],
        payments=[],
        alerts=[],
        actions=[],
        audit=[],
        reviews=[],
        partners=[],
        tickets=[
            dict(
                id="test-ticket",
                email="example@example.test",
                customer="Customer",
                company="Orchid",
                topic="Reports",
                body="Where are the reports?",
                phase="open",
                created="2026-12-01",
                actor="test",
                reply=None,
            )
        ],
    )

    authorized = True
    owner_requests = []

    def handler(route):
        request = route.request
        u = url.urlparse(request.url)
        if u.hostname == "127.0.0.1":
            return route.continue_()

        # Local fixtures only. No external requests pass through.
        def reply(value, headers={}):
            return route.fulfill(
                json=value,
                headers={
                    "access-control-allow-origin": "*",
                    "access-control-expose-headers": "content-range",
                    **headers,
                },
            )

        if request.method == "OPTIONS":
            return reply(
                {},
                {
                    "access-control-allow-methods": "POST,GET,PATCH,DELETE,OPTIONS",
                    "access-control-allow-headers": "*",
                },
            )
        if u.path == "/auth/v1/token":
            return reply(
                {
                    "access_token": "fixture-session",
                    "refresh_token": "fixture-refresh",
                    "expires_in": 3600,
                    "expires_at": int(time.time()) + 3600,
                    "token_type": "bearer",
                    "user": user,
                }
            )
        if u.path == "/rest/v1/rpc/zg_owner_profile":
            if not authorized:
                return route.fulfill(
                    body="null",
                    content_type="application/json",
                    headers={"access-control-allow-origin": "*"},
                )
            return reply({"name": "JK Singh", "email": user["email"]})
        if u.path == "/rest/v1/rpc/zg_operations":
            owner_requests.append(request.post_data_json["op"])
            cmd = request.post_data_json
            op = cmd["op"]
            if op != "load":
                actions.append(op)
                args = cmd["params"]
                if op == "ticket":
                    office["tickets"][0].update(args)
                if op == "partner":
                    office["partners"].append(dict(args, enabled=True))
                if op == "suspend":
                    office["partners"][0]["enabled"] = False
                if op == "review":
                    office["reviews"].append(args)
            return reply(office)
        if u.path == "/rest/v1/rpc/zg_workspace":
            return reply({"state": "trial"})
        if u.path in ("/rest/v1/rpc/workspace_session", "/rest/v1/rpc/has_permission"):
            return reply(True)
        if u.path == "/rest/v1/organization_members":
            return reply(orgs)
        if u.path == "/rest/v1/emissions_records":
            if request.method == "POST":
                new = request.post_data_json
                for r in new:
                    assert (
                        r["org_id"] == "Ocean"
                        and r["created_by"] == user["id"]
                        and r["co2e_kg"] == 675
                    )
                    data[r["org_id"]].append(r)
                return reply([])
            query = url.parse_qs(u.query)
            if "org_id" not in query:
                errors.append("Missing org filter")
                return reply([])
            key = query["org_id"][0][3:]
            rows = data[key]
            return reply(
                rows,
                {"content-range": "0-" + str(len(rows) - 1) + "/" + str(len(rows))},
            )
        if u.path == "/auth/v1/logout":
            return reply({})
        errors.append(u.path)
        return route.abort()

    page.route("**/*", handler)
    try:
        page.goto("http://127.0.0.1:" + sys.argv[1] + "/login")
        page.locator("#email").fill(user["email"])
        page.locator("#password").fill("ExampleOnly@2026")
        page.get_by_role("button", name="Sign in", exact=True).click()
        expect(page.locator(".zg-switch")).to_contain_text("Ocean")
        expect(page.locator(".zg-figure")).to_contain_text("13.0")
        page.get_by_role("button", name="Add activity").click()
        page.get_by_label("Quantity").fill("1000")
        page.get_by_role("dialog").get_by_role("button", name="Add activity").click()
        expect(page.locator(".zg-figure")).to_contain_text("13.7")
        page.locator(".zg-switch").click()
        page.locator(".zg-option").filter(has_text="River").click()
        expect(page.locator(".zg-figure")).to_contain_text("2.6")
        assert page.get_by_role("button", name="Add activity").count() == 0
        assert page.get_by_role("button", name="Export report").count() == 0
        assert len(data["River"]) == 1
        base = "http://127.0.0.1:" + sys.argv[1]
        page.goto(base + "/demo")
        expect(page.locator(".zg-switch")).to_contain_text("Demo workspace")
        page.get_by_role("link", name="Calculator", exact=True).click()
        page.reload()
        expect(page.locator(".zg-switch")).to_contain_text("Demo workspace")
        page.get_by_label("Quantity").fill("1000")
        page.get_by_role("button", name="Save activity").click()
        expect(page.locator(".zg-switch")).to_contain_text("Demo workspace")
        expect(
            page.get_by_role("heading", name="Activity log", exact=True)
        ).to_be_visible()
        assert len(data["River"]) == 1 and len(data["Ocean"]) == 2
        page.goto(base + "/dashboard")
        expect(page.locator(".zg-switch")).to_contain_text("River")
        expect(page.locator(".zg-figure")).to_contain_text("2.6")
        assert page.get_by_role("button", name="Add activity").count() == 0
        page.locator(".zg-person").click()
        page.get_by_role("link", name="Business operations").click()
        expect(page.locator(".launch-owner")).to_contain_text(
            "JK Singh · Owner · zerograph.in@gmail.com"
        )
        print("PASS owner link, name and email on the authorized dashboard fixture")

        def tab(name):
            btn = page.get_by_role("button", name=name, exact=True)
            btn.click()
            expect(btn).to_have_attribute("aria-pressed", "true")
            print("PASS owner UI fixture", name)

        expect(page.locator(".launch-stats")).to_contain_text("2,999")
        page.get_by_role("button", name="Refresh", exact=True).click()
        tab("Organizations")
        page.get_by_label("Search organizations").fill("orchid")
        expect(page.locator("tbody")).to_contain_text("Orchid")
        tab("Billing")
        expect(page.get_by_text("Transactions and refunds")).to_be_visible()
        tab("Inbox")
        page.get_by_label("In-app reply").fill("Open the Reports tab.")
        page.get_by_label("Status").select_option("closed")
        page.get_by_role("button", name="Save request").click()
        expect(page.get_by_text("Saved", exact=True).first).to_be_visible()
        tab("Verification")
        for name, val in [
            ("body", "Example only"),
            ("email", "example@example.test"),
            ("accreditation", "TEST ONLY"),
            ("scope", "Test site"),
            ("valid_until", "2030-12-01"),
        ]:
            page.locator("input[name=" + name + "]").fill(val)
        page.get_by_role("checkbox").check()
        page.get_by_role("button", name="Enable signatory").click()
        page.get_by_role("button", name="Suspend signatory").click()
        expect(page.get_by_text("Suspended", exact=True)).to_be_visible()
        tab("Reviews")
        for name, val in [
            ("subject", "Grid update"),
            ("source", "CEA v22"),
            ("notes", "Test review"),
            ("review_on", "2027-12-01"),
        ]:
            page.locator("input[name=" + name + "]").fill(val)
        page.get_by_role("button", name="Record review").click()
        expect(page.locator("tbody")).to_contain_text("Grid update")
        tab("Activity")
        tab("Overview")
        assert actions == ["ticket", "partner", "suspend", "review"], actions
        authorized = False
        before = len(owner_requests)
        page.goto(base + "/owner")
        expect(page.get_by_text("Owner access required", exact=True)).to_be_visible()
        expect(page.locator(".launch-stats")).to_have_count(0)
        assert len(owner_requests) == before
        print("PASS public email match alone reveals no operations or metrics")
        page.goto(base + "/dashboard")
        page.locator(".zg-person").click()
        page.get_by_role("button", name="Sign out").click()
        expect(page.locator(".zg-switch")).to_contain_text("My inventory")
        expect(page.locator(".zg-figure")).to_have_text("—")
        assert not errors, errors
        print(
            "PASS mocked auth, account selection, org-scoped totals, draft insert, viewer role, sign out"
        )
    except:
        print(page.url, errors, page.locator("body").inner_text()[:480])
        raise
    finally:
        b.close()
