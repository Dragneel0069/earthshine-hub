"""Guard the billing hold and verify public journeys against the built site."""
import re
import shutil
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

base = "https://zerograph.in" if sys.argv[1] == "live" else "http://127.0.0.1:" + str(int(sys.argv[1]))
expect.set_options(timeout=35000)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    context = browser.new_context(service_workers="block", reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(35000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("Object.defineProperty(navigator,'doNotTrack',{value:'1'})")

    def check_request(request):
        url = urlparse(request.url)
        if url.path.endswith("/business-billing") or url.hostname in {"rzp.io", "razorpay.com"} or (url.hostname or "").endswith(".razorpay.com"):
            errors.append("Unexpected payment request " + url.path)

    context.on("request", check_request)

    def visit(path):
        result = page.goto(base + path, wait_until="domcontentloaded")
        assert result.status == 200, (path, result.status)
        expect(page.locator("h1").first).to_be_visible()

    for path, action in [("/pricing", "Request Business access"), ("/billing", "Contact us about Business")]:
        visit(path)
        expect(page.get_by_text("Online payments are paused", exact=False).first).to_be_visible()
        expect(page.locator('a[href*="razorpay"],a[href*="rzp.io"]')).to_have_count(0)
        for width in (320, 390, 768, 1440):
            page.set_viewport_size({"width": width, "height": 850})
            assert page.evaluate("document.documentElement.scrollWidth") <= width
        page.get_by_role("link", name=action, exact=True).click()
        expect(page.locator('select[name="topic"]')).to_have_value("Business subscription")
    print("PASS enquiry-only billing, no provider requests")

    visit("/factors")
    expect(page).to_have_url(re.compile("/demo$"))
    expect(page.get_by_role("heading", name="Explore a sample inventory")).to_be_visible()

    page.set_viewport_size({"width": 390, "height": 844})
    visit("/")
    expect(page.locator('a[href*="/marketplace"]')).to_have_count(0)
    menu = page.locator("header details")
    toggle = menu.locator("summary")
    toggle.click()
    page.keyboard.press("Escape")
    expect(menu).not_to_have_attribute("open", "")
    expect(toggle).to_be_focused()
    toggle.click()
    menu.get_by_role("link", name="Features").click()
    expect(page).to_have_url(re.compile(r"/#platform$"))
    expect(menu).not_to_have_attribute("open", "")
    expect(page.locator("#platform")).to_be_in_viewport()
    assert not errors, errors
    assert page.goto(base + "/marketplace", wait_until="domcontentloaded").status == 404
    print("PASS mobile menu, keyboard dismissal and retired route")
    browser.close()
