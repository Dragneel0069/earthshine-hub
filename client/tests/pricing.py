"""Check checkout navigation after the initial session event on a fresh visit."""
import os
from playwright.sync_api import sync_playwright

origin = os.getenv("TEST_ORIGIN", "http://localhost:3000")
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROME_PATH", "/usr/bin/chromium"))
    for ready in [True, False]:
        page = browser.new_page()
        page.route("**/api/v1/business-billing", lambda route: route.fulfill(json={"ready": ready, "version": 2}))
        page.goto(origin + "/pricing")
        if ready:
            link = page.get_by_role("link", name="View Business plan")
            assert link.get_attribute("href", timeout=15000) == "/billing"
        else:
            page.get_by_text("Online checkout is currently unavailable.", exact=False).wait_for(timeout=15000)
            link = page.get_by_role("link", name="Request Business access")
            assert link.get_attribute("href") == "/contact?plan=Business"
        page.close()
    browser.close()
    print("Both simulated checkout states passed")
