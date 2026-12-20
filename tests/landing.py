"""Public journey checks against a preview port or the published site.

Use a fresh browser context. No account, message or payment is created.
"""

import re
import shutil
import sys
from playwright.sync_api import expect, sync_playwright

base = (
    "https://zerograph.in"
    if sys.argv[1] == "live"
    else "http://127.0.0.1:" + sys.argv[1]
)
expect.set_options(timeout=20000)

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(
        service_workers="block", viewport={"width": 1440, "height": 900}
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def visit(path):
        response = page.goto(base + path, wait_until="domcontentloaded", timeout=50000)
        assert response.ok, (path, response.status)
        expect(page.locator("h1").first).to_be_visible()

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def link(name):
        return page.get_by_role("link", name=name, exact=True)

    try:
        visit("/")
        expect(page.locator("h1")).to_contain_text("Measure your footprint.")
        expect(page.locator(".lp-metrics")).to_have_count(0)
        expect(page.locator("body")).not_to_contain_text("1,193.9")
        expect(page.locator(".lp-grid-detail")).to_contain_text("0.675 kg CO₂/kWh")
        page.locator(".lp-years button").nth(5).click()
        expect(page.locator(".lp-grid-detail")).to_contain_text("0.710 kg CO₂/kWh")
        expect(page.get_by_label("Electricity financial year")).to_have_value("2024")
        page.locator(".lp-years button").last.click()
        button("Preview fictional dashboard").click()
        expect(page.locator(".lp-demo")).to_contain_text("Fictional data")
        expect(page.locator(".lp-metric-value").first).to_contain_text("1,193.9")
        page.locator(".lp-metrics button").nth(2).click()
        expect(page.locator(".lp-ring")).to_contain_text("43.6%")
        button("Quarterly").click()
        expect(page.locator(".lp-plot button")).to_have_count(4)
        page.locator(".lp-plot button").first.focus()
        expect(page.locator(".lp-plot strong")).to_contain_text("tCO₂e")
        page.get_by_label("Demo financial year").select_option("1")
        expect(page.locator(".lp-metric-value").first).not_to_contain_text("1,193.9")
        button("Monthly").click()
        expect(page.locator(".lp-plot button")).to_have_count(12)
        button("Back to CEA data").click()
        expect(page.locator(".lp-metrics")).to_have_count(0)
        button("Solutions").click()
        link("Logistics").click()
        expect(page.locator(".lp-industry")).to_contain_text("fleet fuel")
        for idx, factor in enumerate(["diesel", "grid", "freight", "lpg", "grid"]):
            page.locator(".lp-tabs button").nth(idx).click()
            expect(page.locator(".lp-industry a")).to_have_attribute(
                "href", "/calculator?factor=" + factor
            )
        page.locator("summary").first.click()
        expect(page.locator("details p").first).to_be_visible()
        print("PASS hero, interactive charts, all five industry options and FAQ")
        button("Preview sample PDF").click()
        dialog = page.get_by_role("dialog", name="Sample carbon report")
        expect(dialog).to_be_visible()
        with page.expect_download() as download:
            dialog.get_by_role("button", name="Download PDF").click()
        assert download.value.path().read_bytes().startswith(b"%PDF-")
        button("Close preview").click()
        expect(dialog).not_to_be_visible()
        print("PASS sample PDF preview and download")
        amount = page.get_by_label("Monthly electricity consumption")
        expect(amount).to_have_value("")
        expect(button("Continue in calculator")).to_be_disabled()
        amount.fill("1000")
        expect(page.locator(".lp-output")).to_contain_text("675 kg")
        amount.fill("-10")
        expect(button("Continue in calculator")).to_be_disabled()
        amount.fill("2000")
        expect(page.locator(".lp-output")).to_contain_text("1,350 kg")
        page.get_by_label("Electricity financial year").select_option("2024")
        expect(page.locator(".lp-output")).to_contain_text("1,420 kg")
        button("Continue in calculator").click()
        expect(page.get_by_label("Activity type")).to_have_value("grid")
        expect(page.get_by_label("Quantity")).to_have_value("2000")
        expect(page.get_by_label("Financial year")).to_have_value("2024")
        expect(page.locator(".zg-result")).to_contain_text("1,420 kg")
        print("PASS invalid input, factor update and calculator handoff")
        visit("/pricing")
        link("View Business plan").click()
        expect(page.locator("h1")).to_contain_text("ZeroGraph Business")
        expect(page.locator(".billing-price")).to_contain_text("₹2,999")
        link("Billing support").click()
        expect(page.locator("form select")).to_have_value("Business subscription")
        page.locator('input[name="name"]').fill("Test Example")
        page.locator('input[name="company"]').fill("Demo Company")
        page.locator('input[name="email"]').fill("example@example.org")
        page.locator("textarea").fill("Demo for a single facility")
        assert page.locator("form").evaluate("(form) => form.checkValidity()")
        visit("/methodology")
        page.get_by_label("Factor financial year").select_option("2024")
        expect(page.locator(".lp-table")).to_contain_text("0.71 kg")
        visit("/security")
        expect(page.locator("h1")).to_contain_text("Control who")
        print("PASS pricing, pilot form, methodology and security")
        page.set_viewport_size({"width": 390, "height": 844})
        visit("/")
        button("Open menu").click()
        button("Product").click()
        link("Electricity calculator").click()
        expect(page.locator(".lp-estimate")).to_be_in_viewport()
        page.locator(".lp-intro a").first.click()
        expect(page).to_have_url(re.compile("/calculator$"))
        expect(page.get_by_label("Activity type")).to_be_visible()
        visit("/")
        link("Explore sample data").click()
        expect(page).to_have_url(re.compile("/demo$"))
        expect(page.locator(".zg-figure")).to_contain_text("1,193.9")
        assert not errors, errors
        print("PASS mobile menu, calculator and demo")
    finally:
        browser.close()
