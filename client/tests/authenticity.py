"""Read-only public-page checks. The optional storage fixture is local to this browser."""

import re
import shutil
import sys

from playwright.sync_api import expect, sync_playwright

base = (
    "https://zerograph.in"
    if sys.argv[1] == "live"
    else "http://127.0.0.1:" + sys.argv[1]
)
contact = "zerograph.in@gmail.com"
guides = [
    "understanding-scope-emissions",
    "getting-started-carbon-accounting",
    "csrd-compliance-guide",
    "carbon-offsets-guide",
]
paths = [
    "/",
    "/platform",
    "/security",
    "/pricing",
    "/contact",
    "/privacy",
    "/terms",
    "/billing",
    "/exchange",
    "/login",
    "/signup",
    "/methodology",
    "/tools/industry",
    "/certifications",
    "/quiz",
    "/blog",
    *["/blog/" + slug for slug in guides],
    "/activity",
    "/data-import",
    "/help",
    "/settings",
    "/calculator",
    "/dashboard",
    "/reports",
    "/factors",
    "/plan",
    "/verify",
]
unsupported = re.compile(
    r"1,193\.9|Verdant Labs|1800-XXX|\[Address Line|\[City, State|9500040005|Private Limited|"
    r"we list only|offset now|trees to offset|verified Indian carbon|GHG Protocol aligned|"
    r"phase 3 of the backend|tracking upgrade|data protection officer|marketing cookies|"
    r"guaranteed savings|trusted by|\d+\+ companies|within 90 days|"
    r"(info|support|privacy|legal|security)@zerograph\.in",
    re.I,
)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(
        service_workers="block", viewport={"width": 1366, "height": 850}
    )
    page.set_default_timeout(25000)
    expect.set_options(timeout=20000)
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))

    def visit(path):
        response = page.goto(base + path, wait_until="domcontentloaded", timeout=45000)
        assert response.ok, (response.status, path)
        expect(page.get_by_role("heading").first).to_be_visible()

    try:
        for path in paths:
            visit(path)
            page.evaluate("document.fonts.ready")
            text = page.locator("body").inner_text()
            metadata = page.locator(
                'meta,script[type="application/ld+json"]'
            ).evaluate_all('(els)=>els.map(e=>e.content||e.textContent).join(" ")')
            found = unsupported.search(text + " " + metadata)
            assert not found, (path, found.group() if found else None)
            if path.startswith("/blog/"):
                expect(page.locator("article a[target='_blank']").first).to_be_visible()
            if path in ["/", "/platform"]:
                assert not re.search(r"\d+(?:\.\d+)?%|\d+ tCO₂e", text), path
                assert page.locator(".lp-years b").all_text_contents() == [
                    "0.713",
                    "0.703",
                    "0.715",
                    "0.716",
                    "0.727",
                    "0.710",
                    "0.675",
                ]
                expect(
                    page.locator(".lp-reference a[target='_blank']")
                ).to_have_attribute(
                    "href", "https://cea.nic.in/api/cdm-report-version/view-pdf/en/82"
                )
            if path == "/methodology":
                expect(page.locator(".lp-table tbody tr")).to_have_count(19)
                expect(
                    page.locator('.lp-table a[href^="https://www.gov.uk/"]')
                ).to_have_count(11)
                page.get_by_label("Factor financial year").select_option("2026")
                expect(page.locator(".lp-table tr").nth(1)).to_contain_text("(proxy)")
                expect(page.locator(".lp-estimate a")).to_contain_text("(proxy)")
            if path == "/dashboard":
                expect(page.locator(".zg-figure")).to_have_text("—")
                expect(page.get_by_text("No entries", exact=True)).to_have_count(3)
            if path == "/certifications":
                expect(page.locator('a[href*="nabcb.qci.org.in"]')).to_have_count(1)
                expect(page.locator('main a[href="/verify"]').first).to_be_visible()
            if path in ("/terms", "/privacy", "/help", "/contact"):
                assert contact in text and "**" not in text
            if path in ("/help", "/contact"):
                expect(page.locator('a[href^="mailto:"]')).to_have_attribute(
                    "href", re.compile(r"^mailto:" + re.escape(contact) + r"(?:\?|$)")
                )
            if path == "/contact":
                assert contact in metadata
            if path in ("/", "/contact"):
                assert "JK Singh" not in text
            if path == "/tools/industry":
                page.get_by_label("Financial year").select_option("2025")
                expect(page.locator("#subtotal")).to_contain_text("Enter a quantity")
                grid = page.get_by_label("Grid electricity")
                grid.fill("1000")
                page.get_by_label("Diesel (mineral)").fill("100")
                expect(page.locator("#subtotal h2")).to_contain_text("941.155 kg CO₂e")
                grid.fill("-1")
                expect(page.locator("#subtotal h2")).to_have_count(0)
                page.get_by_role("button", name="Clear inputs").click()
                expect(grid).to_have_value("")
            if path == "/quiz":
                for check in page.get_by_role("checkbox").all():
                    check.check()
                expect(page.locator(".lp-guide-note")).to_contain_text(
                    "Review your supporting records"
                )
                page.get_by_role("button", name="Clear checklist").click()
                expect(page.locator(":checked")).to_have_count(0)
            if path == "/blog":
                page.get_by_role("searchbox").fill("CSRD")
                expect(page.locator(".lp-guide-grid article")).to_have_count(1)
                page.get_by_role("searchbox").fill("")
            for width in (320, 390, 768, 1366):
                page.set_viewport_size({"width": width, "height": 850})
                page.wait_for_timeout(80)
                actual = page.evaluate("document.documentElement.scrollWidth")
                if actual > width:
                    errors.append((path, width, actual))
        print(
            "PASS",
            len(paths),
            "public routes, article references, proxy labels, missing-data displays and calculators",
        )
        if sys.argv[1] != "live":
            visit("/demo")
            page.evaluate("""() => {
                const key='zerograph.inventory.v1';
                localStorage.setItem(key,JSON.stringify({selected:"demo",revision:5,spaces:[{id:"demo",name:"Saved demo",rows:[]}]}))
            }""")
            visit("/dashboard")
            expect(page.locator(".zg-switch")).to_contain_text("My inventory")
            visit("/demo")
            expect(page.locator(".zg-switch")).to_contain_text("Saved demo")
            assert (
                page.evaluate(
                    "JSON.parse(localStorage.getItem('zerograph.inventory.v1')).revision"
                )
                == 5
            )
            print(
                "PASS older browser selection preserved without modifying saved edits"
            )
        assert not errors, errors
        print("PASS layouts at 320, 390, 768 and 1366 pixels")
    finally:
        browser.close()
