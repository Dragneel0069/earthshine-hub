"""Run against a local production build using the preview port as the argument."""

import shutil
from playwright.sync_api import sync_playwright, expect
import sys, time, urllib.parse as url
from datetime import datetime, timedelta, timezone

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
    plan = "active"
    estimate = None
    filing_fixture = False
    shared_drafts = {}
    owner_requests = []

    now = datetime.now(timezone.utc)
    supplier_requests = [
        dict(
            id="00000000-0000-4000-8000-00000000000" + str(index),
            kind="supplier",
            recipient="fixture@example.test",
            firm=firm,
            topic="Meter readings",
            created=(now - timedelta(days=age)).isoformat(),
            expires=(now + timedelta(days=30-age)).isoformat(),
            **({"responded": now.isoformat()} if index == 3 else {}),
        )
        for index, firm, age in [(1, "Overdue supplier", 10), (2, "New supplier", 2), (3, "Answered supplier", 15)]
    ]

    def handler(route):
        global estimate
        request = route.request
        u = url.urlparse(request.url)
        if u.hostname == "127.0.0.1" and u.path == "/api/v1/satellite-scenes":
            assert request.post_data_json["organizationId"] == "Ocean"
            return route.fulfill(json={"scenes": [{"id": "fixture-sentinel-2", "date": "2025-01-01T00:00:00Z",
                "cloud": 12, "url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/fixture-sentinel-2"}]})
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
            return reply({"state": plan})
        if u.path == "/rest/v1/rpc/zg_free_estimate":
            assert request.headers.get("authorization") == "Bearer fixture-session"
            quantity = request.post_data_json["p_kwh"]
            if quantity is not None and estimate is None:
                estimate = {"used": True, "kwh": quantity, "kg": quantity * 0.675, "gas": "CO₂",
                            "period": "FY 2025–26", "source": "Central Electricity Authority v22"}
            return reply(estimate or {"used": False})
        if u.path in ("/rest/v1/rpc/workspace_session", "/rest/v1/rpc/has_permission"):
            return reply(True)
        if u.path == "/rest/v1/organization_members":
            return reply(orgs)
        if u.path == "/rest/v1/rpc/report_workpaper":
            command = request.post_data_json
            assert command["workspace"] == "Ocean"
            name = command["workpaper"]
            if command["operation"] == "save":
                assert command["expected_revision"] == (shared_drafts.get(name) or {}).get("revision")
                shared_drafts[name] = {"revision": (command["expected_revision"] or 0) + 1, "draft": command["payload"]}
            if name not in shared_drafts:
                return route.fulfill(body="null", content_type="application/json",
                                     headers={"access-control-allow-origin": "*"})
            return reply(shared_drafts[name])
        if u.path == "/rest/v1/rpc/report_workspace":
            cmd = request.post_data_json
            args = cmd["args"]
            if cmd["task"] == "view":
                name = args["org"]
                allowed = any(o["org_id"] == name and o["org_role"] != "viewer" for o in orgs)
                if not allowed:
                    return route.fulfill(status=403, json={"message": "Report access required"},
                                         headers={"access-control-allow-origin": "*"})
                divisor = 1 if name == "Ocean" else 2
                scopes = [{"factor": {"scope": 1}, "kg": 1000 * divisor},
                          {"factor": {"scope": 2}, "kg": 500 * divisor}]
                if name == "River":
                    scopes.append({"factor": {"scope": 3}, "kg": 3000})
                return reply({
                    "meta": {"state": "issued", "id": args["id"], "version": 1, "digest": "d" * 64},
                    "pack": {"rows": scopes, "year": args["year"]},
                })
            assert cmd["task"] == "load" and args["org"] == "Ocean"
            rows = [{
                "id": "filing-entry", "date": str(args["year"]) + "-04-01", "site": "Pune",
                "quantity": 100, "kg": 200, "note": "",
                "factor": {"key": "filing-fixture", "label": "Test fuel", "scope": 1,
                           "unit": "L", "rate": 2, "source": "Fixture 2025", "category": "Fuel"},
            }] if filing_fixture else []
            return reply({"pack": {"rows": rows, "baseline": None, "year": args["year"]},
                          "versions": [{"id": "00000000-0000-4000-8000-000000000011", "state": "issued"}],
                          "requests": supplier_requests})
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
        expect(page.locator("h1")).to_contain_text("Explore a sample inventory")
        expect(page.get_by_label("Quantity")).to_have_count(0)
        assert len(data["River"]) == 1 and len(data["Ocean"]) == 2
        page.goto(base + "/dashboard")
        expect(page.locator(".zg-switch")).to_contain_text("River")
        expect(page.locator(".zg-figure")).to_contain_text("2.6")
        assert page.get_by_role("button", name="Add activity").count() == 0
        page.locator(".zg-person").click()
        page.get_by_role("link", name="Business operations").click()
        expect(page.locator(".launch-owner")).to_contain_text(
            "Owner · zerograph.in@gmail.com"
        )
        expect(page.locator("body")).not_to_contain_text("JK Singh")
        print("PASS owner link and email on the authorized dashboard fixture")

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
        page.locator(".zg-switch").click()
        page.locator(".zg-option").filter(has_text="Ocean").click()
        page.goto(base + "/reports")
        expect(page.get_by_role("button", name="Setup", exact=True)).to_be_visible()
        expect(page.get_by_role("heading", name="Supplier follow-ups")).to_have_count(0)
        orgs[0]["org_role"] = "admin"
        page.reload()
        page.get_by_role("button", name="Review supplier follow-ups").click()
        table = page.get_by_role("table", name="Unanswered supplier requests", exact=False)
        expect(table).to_contain_text("Overdue supplier")
        expect(table).not_to_contain_text("New supplier")
        expect(table).not_to_contain_text("Answered supplier")
        page.get_by_label("Show supplier requests").select_option("all")
        expect(table).to_contain_text("New supplier")
        expect(table).not_to_contain_text("Answered supplier")
        draft = page.get_by_role("link", name="Open reminder draft for Overdue supplier · Meter readings")
        assert draft.get_attribute("href").startswith("mailto:fixture@example.test?")
        with page.expect_download() as calendar:
            page.get_by_role("button", name="Download supplier reminders").click()
        content = calendar.value.path().read_text()
        assert "BEGIN:VALARM" in content and "fixture@example.test" not in content
        print("PASS supplier follow-up queue, administrator access, calendar and email draft")
        scorecards = page.locator("section").filter(has=page.get_by_role("heading", name="Supplier climate scorecards"))
        scorecards.get_by_label("Supplier request to assess").select_option(label="Answered supplier · Meter readings")
        scorecards.get_by_role("button", name="Add supplier scorecard").click()
        for key in ("Emissions inventory coverage", "Emissions data quality", "Reduction targets and actions", "Measured reduction progress"):
            scorecards.get_by_label(key, exact=False).select_option("4")
        scorecards.get_by_label("Assessor").fill("Reporting manager")
        scorecards.get_by_label("Assessment evidence and rationale").fill("Synthetic supplier response and signed inventory")
        expect(scorecards.get_by_text("Climate practice score 80 / 100")).to_be_visible()
        scorecards.get_by_role("button", name="Save supplier scorecards").click()
        with page.expect_download() as scorecard:
            scorecards.get_by_role("button", name="Download supplier scorecards").click()
        assert "80,Reporting manager" in scorecard.value.path().read_text()
        print("PASS supplier scorecard assessment, score calculation and export")
        page.get_by_role("button", name="Group inventory", exact=True).click()
        page.get_by_label("Group boundary and subsidiaries").fill("Ocean and River, same reporting period")
        page.get_by_label("Consolidation method").select_option("equity")
        company1 = page.get_by_role("group", name="Entity inventory 1")
        company2 = page.get_by_role("group", name="Entity inventory 2")
        company1.get_by_role("button", name="Find current issued report").click()
        expect(company1.get_by_label("Issued report ID")).to_have_value("00000000-0000-4000-8000-000000000011")
        company2.get_by_label("Source organization").select_option("River")
        company2.get_by_label("Issued report ID").fill("00000000-0000-4000-8000-000000000012")
        company2.get_by_label("Equity share (%)").fill("50")
        page.get_by_label("Scope 1 intercompany elimination (tCO₂e)").fill("0.5")
        page.get_by_label("Elimination sources and rationale").fill("Synthetic overlap reconciliation")
        page.get_by_role("button", name="Calculate group inventory").click()
        expect(page.get_by_text("Could not load an issued inventory for River", exact=False)).to_be_visible()
        orgs[1]["org_role"] = "editor"
        page.get_by_role("button", name="Calculate group inventory").click()
        expect(page.get_by_text("At least one entity has missing scope data", exact=False)).to_be_visible()
        balances = page.get_by_role("table", name="Group scope balances")
        expect(balances.get_by_role("row").nth(1)).to_contain_text("1.5")
        expect(balances.get_by_role("row").nth(3)).to_contain_text("1.5")
        with page.expect_download() as group:
            page.get_by_role("button", name="Download group inventory draft").click()
        contents = group.value.path().read_text()
        assert "Synthetic overlap reconciliation" in contents and ("d" * 64) in contents
        print("PASS permitted issued sources, equity share, scope gaps, eliminations and group export")
        page.get_by_role("button", name="Disclosures", exact=True).click()
        expect(page.get_by_role("table", name="IFRS S2 greenhouse gas metrics")).to_contain_text("Review needed")
        page.get_by_label("Climate disclosure framework").select_option("esrs-e1")
        expect(page.get_by_role("table", name="ESRS E1 greenhouse gas metrics")).to_contain_text("Total, market-based")
        page.get_by_label("Governance and oversight").fill("Reviewed by the reporting committee")
        page.get_by_role("button", name="Save climate draft").click()
        page.reload()
        page.get_by_role("button", name="Disclosures", exact=True).click()
        page.get_by_label("Climate disclosure framework").select_option("esrs-e1")
        expect(page.get_by_label("Governance and oversight")).to_have_value("Reviewed by the reporting committee")
        with page.expect_download() as climate:
            page.get_by_role("button", name="Download climate disclosure CSV").click()
        exported = climate.value.path().read_text()
        assert 'Reviewed by the reporting committee' in exported and 'ESRS E1' in exported
        print("PASS climate disclosure frameworks, saved narratives and export")

        registers = page.locator("section").filter(has=page.get_by_role("heading", name="International and filing preparation registers"))
        registers.get_by_role("combobox").select_option("cdp")
        page.get_by_role("button", name="Add register entry").click()
        page.get_by_label("Questionnaire year and version").fill("2026 corporate")
        page.get_by_label("Question ID").fill("TestQ1")
        page.get_by_label("Draft response").fill("Fixture response")
        page.get_by_label("Evidence reference").fill("Working paper 12")
        page.get_by_label("Owner", exact=True).fill("Reporting manager")
        page.get_by_label("Review status").select_option("Reviewed")
        expect(page.get_by_text("1 of 1 entries contain", exact=False)).to_be_visible()
        with page.expect_download() as register:
            page.get_by_role("button", name="Download register CSV").click()
        assert "Fixture response" in register.value.path().read_text()
        page.get_by_role("button", name="Specialist tools", exact=True).click()
        satellite = page.locator("section").filter(has=page.get_by_role("heading", name="Sentinel-2 scene catalogue"))
        satellite.get_by_label("Latitude", exact=True).fill("18.5")
        satellite.get_by_label("Longitude", exact=True).fill("73.8")
        satellite.get_by_role("button", name="Search Sentinel-2 scenes").click()
        expect(satellite.get_by_role("link", name="fixture-sentinel-2")).to_be_visible()
        expect(satellite.get_by_role("table", name="Sentinel-2 catalogue matches")).to_contain_text("12%")
        page.get_by_role("button", name="Add calculation line").click()
        page.get_by_label("Functional units produced").fill("2")
        page.get_by_label("Lifecycle stage").select_option("Materials")
        page.get_by_label("Activity or material").fill("Test material")
        page.get_by_label("Activity quantity").fill("4")
        page.get_by_label("Activity unit", exact=True).fill("kg")
        page.get_by_label("kg CO₂e per activity unit").fill("3")
        page.get_by_label("Factor, method or evidence reference").fill("Fixture 2025")
        page.get_by_role("button", name="Calculate results").click()
        expect(page.locator("dl dd").filter(has_text="Review needed")).to_have_count(2)
        with page.expect_download() as workpaper:
            page.get_by_role("button", name="Download workpaper CSV").click()
        assert "kg CO₂e per functional unit,6" in workpaper.value.path().read_text()
        specialist = page.locator("section").filter(has=page.get_by_role("heading", name="Specialist calculations"))
        specialist.get_by_role("button", name="Load shared draft").click()
        expect(page.get_by_text("This workspace has no shared draft", exact=False)).to_be_visible()
        specialist.get_by_role("button", name="Save shared draft").click()
        expect(page.get_by_text("Saved shared draft revision 1.", exact=True)).to_be_visible()
        page.get_by_label("Activity quantity").fill("99")
        specialist.get_by_role("button", name="Load shared draft").click()
        expect(page.get_by_label("Activity quantity")).to_have_value("4")
        print("PASS evidence register, lifecycle export and shared workspace drafts")

        filing_fixture = True
        page.reload()
        page.get_by_role("button", name="Disclosures", exact=True).click()
        filing_year = int(page.get_by_label("Financial year", exact=True).input_value())
        xml = f"""<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:test="urn:fixture" xmlns:link="http://www.xbrl.org/2003/linkbase" xmlns:xlink="http://www.w3.org/1999/xlink">
          <link:schemaRef xlink:type="simple" xlink:href="https://example.test/taxonomy.xsd"/>
          <xbrli:context id="fy"><xbrli:entity><xbrli:identifier scheme="urn:entity">Ocean</xbrli:identifier></xbrli:entity>
          <xbrli:period><xbrli:startDate>{filing_year}-04-01</xbrli:startDate><xbrli:endDate>{filing_year + 1}-03-31</xbrli:endDate></xbrli:period></xbrli:context>
          <xbrli:unit id="u"><xbrli:measure>test:tCO2e</xbrli:measure></xbrli:unit>
          <test:scope1 contextRef="fy" unitRef="u" decimals="3">9</test:scope1></xbrli:xbrl>"""
        filing = page.locator("section").filter(has=page.get_by_role("heading", name="BRSR filing check", exact=True))
        filing.get_by_label("XBRL instance file").set_input_files(
            {"name": "fixture.xbrl", "mimeType": "application/xml", "buffer": xml.encode()}
        )
        filing.get_by_label("Filing entity and context").select_option("fy")
        filing.get_by_label("ZeroGraph disclosure").select_option("0")
        filing.get_by_label("XBRL concept and unit").select_option("0")
        filing.get_by_role("checkbox").check()
        filing.get_by_role("button", name="Compare values").click()
        with page.expect_download() as xbrl:
            filing.get_by_role("button", name="Download updated XBRL draft").click()
        updated = xbrl.value.path().read_text()
        assert '>0.2</test:scope1>' in updated and 'decimals="3"' in updated and 'taxonomy.xsd' in updated
        print("PASS template-based XBRL draft export")

        plan = "expired"
        page.goto(base + "/dashboard")
        expect(page.get_by_role("heading", name="Subscription required")).to_be_visible()
        expect(page.get_by_role("button", name="Add activity")).to_have_count(0)
        page.get_by_role("link", name="Open my free estimate").click()
        page.get_by_label("Purchased grid electricity (kWh)").fill("1000")
        page.get_by_role("button", name="Use my free calculation").click()
        expect(page.get_by_role("status").filter(has_text="675 kg")).to_be_visible()
        page.reload()
        expect(page.get_by_role("status").filter(has_text="675 kg")).to_be_visible()
        expect(page.get_by_label("Purchased grid electricity (kWh)")).to_have_count(0)
        print("PASS expired subscription, one-time estimate and saved result after reload")
        page.goto(base + "/dashboard")
        page.get_by_role("button", name="Sign out").click()
        expect(page.locator("h1")).to_contain_text("Explore a sample inventory")
        assert not errors, errors
        print(
            "PASS mocked auth, account selection, org-scoped totals, draft insert, viewer role, sign out"
        )
    except:
        print(page.url, errors, page.locator("body").inner_text()[:480])
        raise
    finally:
        b.close()
