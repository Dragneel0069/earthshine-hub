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
        expect(page.locator("h1")).to_contain_text("Carbon accounting,")
        expect(page.locator("#platform article")).to_have_count(8)
        expect(page.get_by_text("ISO 14064-1 inventory reporting controls", exact=False)).to_be_visible()
        link("Try one free estimate").click()
        expect(page.locator("h1")).to_have_text("Your free electricity estimate")
        expect(page.get_by_label("Purchased grid electricity (kWh)")).to_have_count(0)
        expect(link("Create a free account")).to_be_visible()
        for route in ("/calculator", "/reports", "/factors", "/demo/reports"):
            visit(route)
            expect(page).to_have_url(re.compile("/demo$"))
            expect(page.locator("h1")).to_have_text("Explore a sample inventory")
        visit("/billing")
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
        expect(page).to_have_url(re.compile("/assurance$"))
        expect(page.get_by_role("heading", name="Independent verification")).to_be_visible()
        expect(link("Verify an issued report")).to_be_visible()
        expect(page.get_by_label("Factor financial year")).to_have_count(0)
        visit("/security")
        expect(page.locator("h1")).to_contain_text("Control who")
        print("PASS public marketing, trial removal, read-only demo, assurance and billing support")
        page.set_viewport_size({"width": 390, "height": 844})
        visit("/")
        page.locator("header summary").click()
        page.locator("header details").get_by_role("link", name="Standards").click()
        expect(page).to_have_url(re.compile("/assurance$"))
        visit("/")
        link("Explore sample data").click()
        expect(page).to_have_url(re.compile("/demo$"))
        expect(page.locator("h1")).to_contain_text("Explore a sample inventory")
        assert not errors, errors
    finally:
        browser.close()
