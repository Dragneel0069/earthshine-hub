"""Run against a local production build using the preview port as the argument."""

import shutil
from playwright.sync_api import sync_playwright, expect
import sys, time, urllib.parse as url

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = b.new_page(service_workers="block")
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    user = {
        "id": "user-a",
        "aud": "authenticated",
        "role": "authenticated",
        "email": "sample@example.org",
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
