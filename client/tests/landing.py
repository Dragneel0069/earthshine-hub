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
        page.locator('input[name="amount"]').fill("1000")
        button("Calculate emissions").click()
        expect(page.locator("output")).to_contain_text("675 kg")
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
        page.get_by_label("Factor financial year").select_option("2024")
        expect(page.locator(".lp-table")).to_contain_text("0.71 kg")
        visit("/security")
        expect(page.locator("h1")).to_contain_text("Control who")
        print("PASS pricing, pilot form, methodology and security")
        page.set_viewport_size({"width": 390, "height": 844})
        visit("/")
        page.locator("header summary").click()
        page.locator("header details").get_by_role("link", name="Calculator").click()
        expect(page).to_have_url(re.compile("/calculator$"))
        expect(page.get_by_label("Activity type")).to_be_visible()
        visit("/")
        link("Explore demo").click()
        expect(page).to_have_url(re.compile("/demo$"))
        expect(page.locator("h1")).to_contain_text("Emissions overview")
        assert not errors, errors
    finally:
        browser.close()
