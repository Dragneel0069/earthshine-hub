"""Run against a local production build using the preview port or path to the portable HTML file."""

import shutil, tempfile
import sys, csv, pathlib, math, re, time
from playwright.sync_api import sync_playwright, expect

artifacts = tempfile.TemporaryDirectory()
root = pathlib.Path(artifacts.name)
portable = sys.argv[1].endswith(".html")
url = (
    "https://zerograph-test.invalid/ZeroGraph.html#"
    if portable
    else "http://127.0.0.1:" + sys.argv[1]
)
with sync_playwright() as p:
    expect.set_options(timeout=30000)
    b = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = b.new_page(
        viewport={"width": 1366, "height": 830},
        accept_downloads=True,
        service_workers="block",
    )
    errors = []
    if portable:
        # Serve only the bundled document from an in-memory test fixture.
        # No browser access to the host filesystem or network is needed.
        payload = pathlib.Path(sys.argv[1]).read_bytes()
        page.route(
            url[:-1],
            lambda route: route.fulfill(
                body=payload, content_type="text/html; charset=utf-8"
            ),
        )
        page.context.set_offline(True)
        page.on(
            "request",
            lambda req: (
                errors.append(req.url)
                if req.url.split("#")[0] != url[:-1]
                and req.url.startswith(("http:", "https:"))
                else None
            ),
        )
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on(
        "console", lambda m: print(m.type, m.text[:200]) if m.type == "error" else None
    )
    page.set_default_timeout(15000)
    page.goto(url + "/dashboard", wait_until="domcontentloaded", timeout=50000)

    def btn(name, ctx=page):
        return ctx.get_by_role("button", name=name, exact=True)

    def link(name):
        return page.get_by_role("link", name=name, exact=True)

    def snap(name):
        page.wait_for_timeout(350)
        page.screenshot(path=str(root / (name + ".png")))

    def output(name, file):
        with page.expect_download(timeout=30000) as d:
            btn(name).click()
        d.value.save_as(root / file)

    try:
        page.wait_for_selector("h1", timeout=26000)
        expect(page.locator(".zg-switch")).to_contain_text("My inventory")
        expect(page.locator(".zg-figure")).to_have_text("—")
        page.goto(url + "/demo", wait_until="domcontentloaded")
        expect(page.locator(".zg-demo-note")).to_contain_text("Fictional sample data")
        expect(page.locator(".zg-figure")).to_contain_text("1,193.9")
        print("render ok")
        page.get_by_label("Chart interval").select_option("q")
        expect(page.locator(".zg-col")).to_have_count(4)
        page.get_by_label("Breakdown by").select_option("Scope")
        expect(page.locator(".zg-source-list button")).to_have_count(3)
        btn("Export report").click()
        output("Download PDF", "demo.pdf")
        output("Download activity CSV", "demo.csv")
        rows = list(csv.DictReader((root / "demo.csv").open(encoding="utf-8-sig")))
        assert len(rows) == 72 and math.isclose(
            sum(float(r["kg_co2e"]) for r in rows), 1193920.82724
        )
        page.keyboard.press("Escape")
        expect(btn("Create workspace")).to_have_count(0)
        link("Sign in to create a workspace").click()
        expect(page).to_have_url(re.compile(r"/login$"))
        page.goto(url + "/settings")
        expect(btn("Create browser workspace")).to_have_count(0)
        expect(page.get_by_label("Restore a ZeroGraph backup")).to_have_count(0)
        page.locator(".zg-switch").click()
        expect(page.get_by_role("dialog").get_by_role("link", name="Sign in to create a workspace")).to_be_visible()
        assert page.evaluate('!localStorage.getItem("zerograph.inventory.v1")')
        print("PASS guests cannot create or restore a workspace")
        if portable:
            sys.exit(0)

        # A fixture session lets the following workflow check browser workspaces
        # without creating an account or hitting a live backend.
        key = "sb-zerograph-test-auth-token"
        user = {"id": "test-creator", "aud": "authenticated", "email": "creator@example.test"}
        session = {"access_token": "fixture-session", "refresh_token": "fixture-refresh",
                   "expires_at": int(time.time()) + 3600, "user": user}
        verified = False

        def auth_fixture(route):
            path = route.request.url.split("?", 1)[0]
            headers = {"access-control-allow-origin": "*"}
            if route.request.method == "OPTIONS":
                return route.fulfill(status=204, headers={
                    **headers, "access-control-allow-methods": "GET,POST,OPTIONS",
                    "access-control-allow-headers": "*",
                })
            if path.endswith("/rest/v1/rpc/workspace_session"):
                return route.fulfill(json=verified, headers=headers)
            if path.endswith("/rest/v1/organization_members"):
                return route.fulfill(json=[], headers=headers)
            if path.endswith("/auth/v1/user"):
                return route.fulfill(json=user, headers=headers)
            return route.fulfill(status=404, json={}, headers=headers)
        page.route("https://zerograph-test.supabase.co/**", auth_fixture)
        page.evaluate("([key, session]) => localStorage.setItem(key, JSON.stringify(session))", [key, session])
        page.goto(url + "/dashboard")
        expect(page.get_by_role("heading", name="Verify your email")).to_be_visible()
        page.goto(url + "/demo")
        expect(btn("Create workspace")).to_have_count(0)
        verified = True
        page.reload()

        def open_saved_workspace(name):
            page.goto(url + "/demo")
            page.locator(".zg-switch").click()
            page.get_by_role("dialog").locator(".zg-option").filter(has_text=name).click()

        btn("Create workspace").click()
        dialog = page.get_by_role("dialog")
        dialog.get_by_label("Organization name").fill("Coastal Energy")
        btn("Create workspace", dialog).click()
        expect(page.locator(".zg-switch")).to_contain_text("Coastal Energy")
        page.get_by_label("Financial year").select_option("2025")
        btn("Add activity").click()
        dialog.get_by_label("Quantity").fill("1000")
        dialog.get_by_label("Facility").fill("Delhi")
        expect(dialog.locator(".zg-result")).to_contain_text("675 kg")
        snap("entry")
        btn("Add activity", dialog).click()
        expect(page.locator(".zg-figure")).to_contain_text("0.675")
        open_saved_workspace("Coastal Energy")
        expect(page.locator(".zg-figure")).to_contain_text("0.675")
        btn("Grid electricity").click()
        dialog.get_by_label("Quantity").fill("2000")
        btn("Save changes").click()
        expect(page.locator(".zg-figure")).to_contain_text("1.35")
        page.goto(url + "/demo")
        expect(page.locator(".zg-figure")).to_contain_text("1,193.9")
        link("Reports").click()
        page.reload()
        expect(page.locator(".zg-switch")).to_contain_text("Demo workspace")
        open_saved_workspace("Coastal Energy")
        expect(page.locator(".zg-switch")).to_contain_text("Coastal Energy")
        expect(page.locator(".zg-figure")).to_contain_text("1.35")
        print("CRUD, demo isolation and persistence ok")
        link("Calculator").click()
        page.get_by_label("Activity type").select_option("diesel")
        page.get_by_label("Quantity").fill("100")
        expect(page.locator(".zg-result")).to_contain_text("266.155 kg")
        btn("Save activity").click()
        expect(page.locator("tbody tr")).to_have_count(2)
        page.get_by_label("Filter scope").select_option("1")
        expect(page.locator("tbody tr")).to_have_count(1)
        link("Import data").click()
        output("Download CSV template", "template.csv")
        page.locator("input[type=file]").set_input_files(str(root / "template.csv"))
        btn("Import 2 activities").click()
        expect(page.locator("tbody tr")).to_have_count(4)
        link("Import data").click()
        page.locator("input[type=file]").set_input_files(str(root / "template.csv"))
        expect(page.locator("p[role=alert]")).to_contain_text("Duplicate")
        link("Reports").click()
        expect(page.locator("tfoot")).to_contain_text("2.344386")
        snap("reports")
        output("Download PDF", "check.pdf")
        output("Download activity CSV", "check.csv")
        print("reconciled report")
        link("Settings").click()
        output("Download backup", "backup.json")
        page.get_by_label("Restore a ZeroGraph backup").set_input_files(
            str(root / "backup.json")
        )
        expect(page.locator(".zg-switch")).to_contain_text("(restored)")
        expect(page.locator(".zg-figure")).to_contain_text("2.344386")
        link("Activity log").click()
        btn("Diesel (mineral)").first.click()
        btn("Delete").click()
        btn("Confirm deletion").click()
        expect(page.locator("tbody tr")).to_have_count(3)
        link("Overview").click()
        page.locator(".zg-switch").click()
        page.locator(".zg-option").first.click()
        expect(page.locator(".zg-figure")).to_contain_text("1,193.9")
        page.get_by_label("Financial year").select_option("2024")
        link("Reports").click()
        expect(page.get_by_label("Financial year")).to_have_value("2024")
        link("Reduction plan").click()
        page.locator("input[type=range]").first.fill("50")
        print("filters and reduction scenario ok")
        page.evaluate("(key) => localStorage.removeItem(key)", key)
        for route in [
            "/",
            "/platform",
            "/demo",
            "/pricing",
            "/contact",
            "/methodology",
            "/security",
            "/activity",
            "/reports",
            "/calculator",
            "/data-import",
            "/factors",
            "/plan",
            "/settings",
            "/help",
            "/login",
            "/signup",
        ]:
            page.goto(url + route, wait_until="domcontentloaded")
            page.wait_for_selector("h1:visible, form:visible, .zg-center a")
            for width in [1440, 390, 320]:
                page.set_viewport_size({"width": width, "height": 855})
                page.wait_for_timeout(100)
                sw = page.evaluate("document.body.scrollWidth")
                if sw > width:
                    errors.append((route, sw, width))
                if width == 390 and route in [
                    "/calculator",
                    "/platform",
                    "/reports",
                    "/login",
                ]:
                    snap("mob" + route[1:])
                if width == 1440 and route in ["/platform", "/login"]:
                    snap(route[1:])
        page.goto(url + "/dashboard")
        btn("Open navigation").click()
        link("Reports").last.click()
        expect(page.get_by_role("heading", name="Emissions reports")).to_be_visible()
        print("mobile navigation ok")
        assert not errors, errors
        print("PASS")
    except Exception as e:
        print("FAILED", page.url, errors, page.locator("body").inner_text()[-720:])
        snap("failure")
        raise
    finally:
        b.close()
