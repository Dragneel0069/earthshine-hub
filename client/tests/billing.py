"""Test billing views against local browser fixtures only. Never sends a payment."""

import shutil, sys, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + sys.argv[1]
ref = "090979c3-8fad-4c74-a81b-1c000cc0ccc9"
fake = {"ready": False, "state": "available"}
calls = []
errors = []
user = {
    "id": "admin-fixture",
    "email": "admin@example.org",
    "aud": "authenticated",
    "role": "authenticated",
    "user_metadata": {},
    "app_metadata": {},
}
orgs = [
    {
        "user_id": user["id"],
        "org_id": name,
        "organizations": {"id": name, "name": name, "is_active": True},
        "org_role": role,
        "permissions": ["can_view_emissions"],
        "accepted_at": "2026-01-01",
        "is_active": True,
    }
    for name, role in [("Orchid", "admin"), ("Meadow", "viewer")]
]


def handler(route):
    req = route.request
    u = urlparse(req.url)
    if u.hostname == "127.0.0.1" and u.path != "/api/v1/business-billing":
        return route.continue_()

    def reply(payload):
        return route.fulfill(
            json=payload,
            headers={
                "access-control-allow-origin": "*",
                "access-control-allow-methods": "GET,POST,OPTIONS",
                "access-control-allow-headers": "*",
                "access-control-expose-headers": "content-range",
                "content-range": "*/0",
            },
        )

    if req.method == "OPTIONS":
        return reply({})
    if u.path == "/rest/v1/rpc/zg_owner_profile":
        return reply(False)
    if u.path == "/rest/v1/rpc/zg_workspace":
        return reply({"state": "trial"})
    if u.path == "/auth/v1/token":
        return reply(
            {
                "access_token": "fixture",
                "refresh_token": "example",
                "expires_in": 3600,
                "expires_at": int(time.time()) + 3600,
                "token_type": "bearer",
                "user": user,
            }
        )
    if u.path == "/rest/v1/rpc/workspace_session":
        return reply(True)
    if u.path == "/rest/v1/organization_members":
        return reply(orgs)
    if u.path == "/rest/v1/emissions_records":
        return reply([])
    if u.path == "/api/v1/business-billing":
        d = req.post_data_json
        if d["action"] == "availability":
            return reply({"ready": fake["ready"], "version": 2})
        calls.append(d)
        if d["action"] == "checkout":
            fake["state"] = "checkout"
            fake["cadence"] = d.get("cadence", "monthly")
        if d["action"] == "cancel":
            fake["state"] = "ending"
        result = {"state": fake["state"], "reference": ref}
        if result["state"] == "checkout":
            result["cadence"] = fake["cadence"]
            result["url"] = "https://rzp.io/rzp/Fixture"
        if result["state"] in ("active", "ending"):
            result["until"] = int(time.time()) + 86400
        return reply(result)
    errors.append(u.path)
    return route.abort()


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=shutil.which("chromium"))
    pg = b.new_page(service_workers="block", viewport={"width": 1366, "height": 900})
    pg.route("**/*", handler)
    pg.on("pageerror", lambda err: errors.append(str(err)))
    expect.set_options(timeout=14000)
    pg.set_default_timeout(15000)

    def button(name):
        return pg.get_by_role("button", name=name, exact=True)

    def link(name):
        return pg.get_by_role("link", name=name, exact=True)

    def check(text):
        expect(pg.locator(".billing-actions")).to_contain_text(text)

    try:
        pg.goto(base + "/billing")
        check("Checkout isn’t available yet")
        assert not calls
        for w in (320, 390, 768, 1440):
            pg.set_viewport_size({"width": w, "height": 850})
            assert pg.evaluate("document.documentElement.scrollWidth") <= w
        fake["ready"] = True
        button("Check again").click()
        link("Sign in to continue").click()
        pg.locator("#email").fill(user["email"])
        pg.locator("#password").fill("ExampleOnly@2026")
        button("Sign in").click()
        check("Review your subscription")
        assert calls == [{"action": "status", "org": "Orchid"}], calls
        pg.get_by_label("Organization for billing").select_option("Meadow")
        check("Administrator access required")
        assert button("Prepare secure checkout").count() == 0
        pg.get_by_label("Organization for billing").select_option("Orchid")
        button("Prepare secure checkout").click()
        expect(link("Continue to Razorpay")).to_have_attribute(
            "href", "https://rzp.io/rzp/Fixture"
        )
        assert calls[-1] == {"org": "Orchid", "action": "checkout"}
        pg.context.route(
            "https://rzp.io/rzp/Fixture",
            lambda r: r.fulfill(
                content_type="text/html", body="<h1>Test checkout</h1>"
            ),
        )
        with pg.expect_popup() as checkout:
            link("Continue to Razorpay").click()
        expect(checkout.value.locator("h1")).to_have_text("Test checkout")
        checkout.value.close()
        fake["state"] = "available"
        button("Refresh status").click()
        check("Review your subscription")
        pg.get_by_label("Billing frequency").select_option("yearly")
        check("Save ₹5,998")
        button("Prepare secure checkout").click()
        expect(link("Continue to Razorpay")).to_be_visible()
        check("₹29,990 per year")
        assert calls[-1] == {"org": "Orchid", "action": "checkout", "cadence": "yearly"}
        print("PASS selected annual business ₹29,990, yearly checkout requested")
        fake["state"] = "active"
        button("Refresh status").click()
        check("Business is active")
        button("Cancel at period end").click()
        button("Keep subscription").click()
        assert not any(c["action"] == "cancel" for c in calls)
        pg.set_viewport_size({"width": 320, "height": 860})
        button("Cancel at period end").click()
        assert pg.evaluate("document.documentElement.scrollWidth") == 320
        button("Confirm cancellation").click()
        check("Renewal is off")
        assert calls[-1] == {"org": "Orchid", "action": "cancel", "reference": ref}
        assert not errors, errors
        print(
            "PASS disabled checkout, mobile layout, sign-in return, administrator gate, hosted URL, refresh and confirmed cancellation"
        )
    except:
        print(pg.url, pg.locator("body").inner_text()[:400], calls, errors)
        raise
    finally:
        b.close()
