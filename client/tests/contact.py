"""Public owner/contact regression. Chromium never delivers a message or signs in."""

import sys, re, shutil
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect

base = (
    "https://zerograph.in"
    if sys.argv[1] == "live"
    else "http://127.0.0.1:" + str(int(sys.argv[1]))
)
out = Path(sys.argv[2])
out.mkdir(exist_ok=True, parents=True)
mail = "zerograph.in@gmail.com"
owner = "JK Singh"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(
        viewport={"width": 1366, "height": 940},
        service_workers="block",
        permissions=["clipboard-read", "clipboard-write"],
    )
    page.set_default_timeout(30000)
    expect.set_options(timeout=18000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""Object.defineProperty(navigator,'doNotTrack',{value:'1'});
        window.drafts=[];navigation.addEventListener('navigate',e=>{
        if(e.destination.url.startsWith('mailto:')){e.preventDefault();window.drafts.push(e.destination.url)}
        });""")
    for path in ["/security.txt", "/.well-known/security.txt"]:
        r = page.goto(base + path, wait_until="domcontentloaded", timeout=55000)
        assert r.ok and r.text().splitlines()[0] == "Contact: mailto:" + mail
        print("PASS", path, r.status, r.text().splitlines()[0])
    for path in ["/", "/terms", "/privacy", "/help", "/billing", "/contact", "/owner"]:
        r = page.goto(base + path, wait_until="domcontentloaded", timeout=55000)
        assert r.ok
        expect(page.get_by_role("heading").first).to_be_visible()
        page.evaluate("document.fonts.ready")
        text = page.locator("body").inner_text()
        if path in ["/terms", "/privacy", "/contact"]:
            assert mail in text, path
        if path == "/contact":
            structured_data = page.locator('script[type="application/ld+json"]')
            expect(structured_data.first).to_be_attached()
            assert any(mail in script for script in structured_data.all_text_contents())
        assert owner.casefold() not in page.content().casefold(), path
        emails = set(re.findall(r"[\w.\-]+@gmail\.com", page.content(), re.I))
        assert emails.issubset({mail}), emails
        for url in page.locator('a[href^="mailto:"]').evaluate_all(
            "(els)=>els.map(e=>e.href)"
        ):
            assert urlsplit(url).path == mail, url
        print(
            "PASS", path, r.status, "owner name hidden", "addresses", sorted(emails)
        )
        if path == "/contact":
            page.get_by_label("Your name").fill("Example visitor")
            page.get_by_label("Work email").fill("visitor@example.test")
            page.get_by_label("Organization").fill("Example company")
            page.get_by_label("Message").fill("Please share details for a pilot.")
            page.get_by_role("button", name="Prepare email").click()
            uri = urlsplit(page.evaluate("window.drafts.at(-1)"))
            assert uri.path == mail
            print("PASS captured mailto", uri.path, parse_qs(uri.query)["subject"])
            page.screenshot(path=out / "contact.png", full_page=True)
            page.set_viewport_size({"width": 320, "height": 860})
            assert page.evaluate("document.documentElement.scrollWidth") <= 320
            page.screenshot(path=out / "mobile.png", full_page=True)
            page.set_viewport_size({"width": 1366, "height": 940})
        if path == "/owner":
            expect(page.get_by_text("Private dashboard", exact=True)).to_be_visible()
            expect(page.locator(".launch-stats")).to_have_count(0)
            expect(
                page.get_by_role("link", name="Sign in", exact=True)
            ).to_have_attribute("href", "/login")
            page.screenshot(path=out / "private.png")
            print("PASS signed-out user sees no private statistics")
        if path == "/":
            page.locator("footer").last.scroll_into_view_if_needed()
            page.screenshot(path=out / "footer.png")
    assert not errors, errors
    browser.close()
