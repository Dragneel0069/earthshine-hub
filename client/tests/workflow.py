"""Run against a local production build using the preview port or path to the portable HTML file."""

import shutil, tempfile
import sys, csv, pathlib, math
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
        page.reload()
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
        page.goto(url + "/dashboard")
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
        page.get_by_label("Choose CSV or Excel (.xlsx)").set_input_files(str(root / "template.csv"))
        btn("Import 2 activities").click()
        expect(page.locator("tbody tr")).to_have_count(4)
        link("Import data").click()
        page.get_by_label("Choose CSV or Excel (.xlsx)").set_input_files(str(root / "template.csv"))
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
        if not portable:
            link("Import data").click()
            page.get_by_label("Financial year").select_option("2025")
            component = page.locator("section").filter(has=page.get_by_role("heading", name="Recurring accounting and utility imports"))
            source = component.get_by_label("Accounting or utility CSV")
            csv_file = {
                "name": "utility.csv",
                "mimeType": "text/csv",
                "buffer": b"bill reference,period start,period end,consumption,unit,facility\nB-144,2025-04-01,2025-04-30,1000,kWh,Pune\n",
            }
            source.set_input_files(csv_file)
            component.get_by_label("Feed name").fill("Pune monthly utility")
            component.get_by_role("checkbox").check()
            btn("Preview source import", component).click()
            preview = component.get_by_role("table", name="Source import preview")
            expect(preview).to_contain_text("Ref B-144")
            expect(preview).to_contain_text("2025-04-30")
            btn("Save import mapping", component).click()
            btn("Save source drafts", component).click()
            expect(page).to_have_url(url + "/demo/activity")
            link("Import data").click()
            source.set_input_files(csv_file)
            expect(component.get_by_label("Feed name")).to_have_value("Pune monthly utility")
            component.get_by_role("checkbox").check()
            btn("Preview source import", component).click()
            expect(component.get_by_role("status")).to_contain_text("0 new drafts · 1 already imported")
            expect(btn("Save source drafts", component)).to_have_count(0)
            print("PASS recurring import preview, saved mapping and repeat-upload deduplication")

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
