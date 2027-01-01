"""Check the full workflow against the temporary local services only."""

from accounts import signup, request, rpc, record, create
import os, subprocess, json, base64, time, hashlib, hmac, signal, shutil
from contextlib import contextmanager


def b64(value):
    return base64.urlsafe_b64encode(value).decode().rstrip("=")


@contextmanager
def issuer():
    secret = os.environ["TEST_JWT"].encode()
    content = (
        b64(b'{"alg":"HS256","typ":"JWT"}')
        + "."
        + b64(
            json.dumps({"role": "service_role", "exp": int(time.time() + 300)}).encode()
        )
    )
    token = content + "." + b64(hmac.digest(secret, content.encode(), "sha256"))
    env = {
        **os.environ,
        "SUPABASE_SERVICE_ROLE_KEY": token,
        "SUPABASE_URL": "http://127.0.0.1:58421",
        "SUPABASE_ANON_KEY": "sb_publishable_localfixture",
    }
    proc = subprocess.Popen(
        [
            os.environ["DENO_BIN"],
            "run",
            "--allow-env",
            "--allow-read",
            "--allow-net",
            "--no-lock",
            "--node-modules-dir=none",
            "tests/security/issuer.ts",
        ],
        env=env,
        start_new_session=True,
    )
    try:
        for _ in range(150):
            assert proc.poll() is None, "Test signer terminated"
            try:
                request("/", body={}, port=58423, status=(401,))
                break
            except ConnectionRefusedError:
                time.sleep(0.2)
        yield
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
        proc.wait()


def run():
    owner, uid, a = signup("approver")
    maker, eid, e = signup("maker")
    contact, _, c = signup("outside")
    org = create(a, "Inventory One")
    rpc(
        e,
        "join",
        {
            "ticket": rpc(
                a,
                "invite",
                {"workspace": org, "recipient": maker, "access_role": "editor"},
            )
        },
    )
    ref = {"org": org, "year": 2025}
    deny = (400, 401, 403, 409)

    def call(token, task, status=(200,), **args):
        return request(
            "/rest/v1/rpc/report_workspace",
            token,
            {"task": task, "args": {**ref, **args}},
            status=status,
        )

    def public(id):
        return request("/rest/v1/rpc/verify_inventory", None, {"report_id": id})

    def sign(token, id, status=(200,)):
        return request(
            "/",
            token,
            {**ref, "id": id, "pdf": "client supplied content ignored"},
            port=58423,
            status=status,
        )

    call(None, "load", deny)
    call(c, "load", deny)
    request("/rest/v1/rpc/seal_inventory", a, {"payload": {}}, status=deny)
    row = {
        **record(eid, org),
        "facility_location": "Pune",
        "emission_factor_source": "CEA India v22 · FY 2025–26 · CO₂ only",
    }
    request("/rest/v1/emissions_records", e, row)
    data = call(a, "load")
    assert data["pack"]["rows"][0]["id"] == row["id"]
    profile = dict(
        legal="Inventory One",
        sector="Services",
        method="Control",
        boundary="Pune",
        exclusions="Other sites excluded",
        uncertainty="Meter readings",
        gwp="CO2 only",
        base="2024",
        baseNote="First year",
        isoPurpose="Annual inventory",
        isoUsers="Internal reviewers",
        isoSignificance="Rank indirect sources by scale and ability to influence",
        revenue="",
        ppp="",
        staff="2",
        production="",
        unit="",
        target="10",
        market="",
        marketNote="No contracts",
        reduction="Efficiency",
        requirements=[dict(site="Pune", scope=2, label="Grid electricity", due=[10])],
        screening=["No records available"] * 15,
        resources=dict(
            waterConsumption="12",
            water="Synthetic water metering schedule",
            plasticWaste="0.4",
            wasteComposition="Synthetic waste manifest",
        ),
    )
    call(e, "profile", profile=profile)
    call(e, "submit", deny)
    attach = dict(
        id=row["id"],
        updated=data["pack"]["rows"][0]["updated"],
        kind="primary",
        note="Utility invoice",
    )
    pdf = dict(
        media="application/pdf",
        data=base64.b64encode(b"%PDF-fixture").decode(),
        name="invoice.pdf",
    )
    call(e, "proof", deny, **attach, file={**pdf, "media": "image/jpeg"})
    call(e, "proof", **attach, file=pdf)
    doc = call(a, "load")["pack"]["rows"][0]["proof"]
    call(c, "file", deny, fileId=doc["id"])
    assert (
        call(a, "file", fileId=doc["id"])["hash"]
        == hashlib.sha256(b"%PDF-fixture").hexdigest()
    )
    first = call(a, "submit")["id"]
    call(a, "prepare", deny, id=first)
    call(e, "prepare", deny, id=first)
    call(a, "return", id=first, reason="More work")
    stale = call(e, "submit")["id"]
    call(e, "profile", profile={**profile, "staff": "3"})
    call(a, "prepare", deny, id=stale)
    call(a, "return", id=stale, reason="New data")
    print(
        "PASS evidence, role separation, unchanged version and signed-in tenant checks"
    )
    broken = call(
        e,
        "profile",
        profile={
            **profile,
            "requirements": [
                dict(site="Pune", scope=2, label="Grid electricity", due=[0, 10])
            ],
        },
    )
    bid = call(e, "submit")["id"]
    sign(a, bid, (422,))
    call(a, "return", id=bid, reason="Missing activity")
    call(e, "profile", profile=profile)
    id = call(e, "submit")["id"]
    assert not public(id)
    sign(e, id, (403,))
    assert sign(a, id)["state"] == "issued"
    record1 = public(id)
    assert record1["assurance"] == "none" and not set(record1).intersection(
        {"org", "maker", "reviewer", "pack"}
    )
    original = base64.b64decode(call(e, "pdf", id=id)["data"])
    assert (
        original.startswith(b"%PDF")
        and hashlib.sha256(original).hexdigest() == record1["sha256"]
    )
    if shutil.which("pdftotext"):
        contents = subprocess.run(
            ["pdftotext", "-layout", "-", "-"], input=original, check=True, capture_output=True
        ).stdout.decode()
        assert "Water consumption" in contents and "12" in contents
        assert "Synthetic water metering schedule" in contents
        assert "Plastic waste" in contents and "0.4" in contents
        print("PASS signed PDF includes the approved BRSR resource figures")
    if os.getenv("TEST_REPORT_DIR"):
        open(os.environ["TEST_REPORT_DIR"] + "/signed.pdf", "wb").write(original)
        json.dump(record1, open(os.environ["TEST_REPORT_DIR"] + "/public.json", "w"))
    from cryptography.hazmat.primitives.asymmetric import ec, utils
    from cryptography.hazmat.primitives import hashes
    from cryptography.exceptions import InvalidSignature

    pub = ec.EllipticCurvePublicKey.from_encoded_point(
        ec.SECP256R1(), bytes.fromhex(record1["key"])
    )
    signature = record1["signature"]
    sig = utils.encode_dss_signature(int(signature[:64], 16), int(signature[64:], 16))
    pub.verify(sig, original, ec.ECDSA(hashes.SHA256()))
    try:
        pub.verify(sig, original + b"change", ec.ECDSA(hashes.SHA256()))
        assert False
    except InvalidSignature:
        pass
    print(
        "PASS server validation, PDF fingerprint, public privacy, signature and tamper rejection"
    )
    invite = dict(
        kind="audit", id=id, email=contact, firm="Fixture", topic="Annual review"
    )
    call(e, "invite", deny, **invite)
    call(a, "invite", **invite)
    ticket = call(c, "inbox")[0]["id"]
    call(e, "view", deny, ticket=ticket)
    assert call(c, "view", ticket=ticket)["meta"]["id"] == id
    assert call(c, "file", ticket=ticket, fileId=doc["id"])["hash"] == doc["hash"]
    call(e, "proof", **attach, file=pdf)
    updated = call(a, "load")["pack"]["rows"][0]["proof"]["id"]
    call(c, "file", deny, ticket=ticket, fileId=updated)
    call(
        c,
        "respond",
        ticket=ticket,
        file=pdf,
        response=dict(
            note="Statement",
            opinion="unmodified",
            level="limited",
            criteria="Fixture only",
        ),
    )
    assert public(id)["assurance"] == "none"
    call(a, "withdraw", id=ticket)
    call(c, "pdf", deny, ticket=ticket)
    call(a, "invite", **{**invite, "kind": "supplier", "topic": "Packaging"})
    ticket = call(c, "inbox")[0]["id"]
    call(c, "view", deny, ticket=ticket)
    call(
        c,
        "respond",
        ticket=ticket,
        file=pdf,
        response=dict(
            note="Primary 2025 supplier submission",
            quantity=30,
            unit="kg",
            rate=1.2,
            source="Packaging audit 2025",
            category=1,
            site="Pune",
            date="2025-06-01",
        ),
    )
    call(e, "accept", deny, id=ticket)
    call(a, "accept", id=ticket)
    call(a, "accept", deny, id=ticket)
    saved = call(e, "load")["pack"]["rows"]
    assert (
        len(saved) == 2 and saved[0]["kg"] == 36 and saved[0]["proof"]["category"] == 1
    )
    assert len(call(a, "view", id=id)["pack"]["rows"]) == 1
    call(
        e,
        "profile",
        profile={
            **profile,
            "requirements": profile["requirements"]
            + [dict(site="Pune", scope=3, label="Packaging", due=[2])],
        },
    )
    second = call(e, "submit")["id"]
    assert sign(a, second)["state"] == "issued" and public(id)["status"] == "superseded"
    call(a, "revoke", id=second, reason="Data corrected")
    assert public(second)["status"] == "revoked"
    print(
        "PASS auditor isolation, assurance gate, withdrawal, supplier intake, supersession and revocation"
    )


if __name__ == "__main__":
    with issuer():
        run()
