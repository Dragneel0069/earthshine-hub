"""Customer regression checks. Only the local build receives real requests."""

import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:" + str(int(sys.argv[1]))
report_id = "a2222222-3333-4444-8888-555555555555"
other_id = "b2222222-3333-4444-8888-555555555555"
record = dict(
    id=report_id, year=2025, version=2, issued="2026-05-01T12:00:00Z",
    status="issued", assurance="none", digest="0" * 64,
)
lookups = []
enquiries = []


def respond(route):
    req = route.request
    if req.url.startswith(base + "/"):
        return route.continue_()
    path = urlsplit(req.url).path
    if path.endswith("/verify_inventory"):
        lookups.append(req.post_data_json["report_id"])
        return route.fulfill(json=record)
    if path.endswith("/zg_contact"):
        enquiries.append(req.post_data_json)
        return route.fulfill(json="test-receipt")
    if path.endswith("/business-billing"):
        return route.fulfill(json={"ready": False, "version": 2})
    route.abort()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(service_workers="block", viewport={"width": 390, "height": 844})
    page.route("**/*", respond)
    expect.set_options(timeout=15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def visit(path):
        page.goto(base + path, wait_until="domcontentloaded")
        expect(page.locator("h1").first).to_be_visible()

    visit("/tools/industry")
    year = page.get_by_role("combobox", name="Financial year", exact=True)
    year.select_option("2024")
    page.get_by_role("link", name="Use a custom factor").click()
    expect(page.get_by_label("Activity type")).to_have_value("custom")
    expect(page.get_by_label("Activity name")).to_be_visible()
    expect(year).to_have_value("2024")
    expect(page.get_by_label("Activity date")).to_have_value("2025-03-31")
    year.select_option("2025")
    expect(page.get_by_label("Activity date")).to_have_value("2026-03-31")
    assert page.get_by_label("Facility", exact=True).bounding_box()["width"] > 250
    print("PASS custom activity, year and mobile fields")

    visit("/billing")
    page.get_by_role("link", name="Contact us about Business").click()
    expect(page.locator("select[name=topic]")).to_have_value("Business subscription")
    page.get_by_label("Your name").fill("Example Tester")
    page.get_by_label("Organization").fill("Test company")
    page.get_by_label("Work email").fill("example@incomplete")
    page.get_by_label("Message").fill("Please explain your Business trial.")
    button("Submit enquiry").click()
    expect(page.locator("form input:invalid")).to_have_count(1)
    page.get_by_label("Work email").fill("example@example.org")
    page.get_by_label("Message").fill("   x   ")
    button("Submit enquiry").click()
    expect(page.get_by_role("alert")).to_contain_text("five characters")
    assert not enquiries
    page.get_by_label("Message").fill(" Please explain your Business trial. ")
    button("Submit enquiry").click()
    expect(page.get_by_text("Request received", exact=False)).to_be_visible()
    assert len(enquiries) == 1 and enquiries[0]["message"] == "Please explain your Business trial."
    expect(button("Enquiry received")).to_be_disabled()
    print("PASS checkout fallback, validation and one simulated enquiry")

    visit("/")
    button("Open menu").click()
    button("Resources").click()
    page.locator("nav").get_by_role("link", name="Check a report").click()
    field = page.get_by_label("Report ID", exact=True)
    alert = page.get_by_role("alert")
    for value in ["   ", "bad-id", "..", "https://example.org/verify/" + report_id]:
        field.fill(value)
        button("Check registry").click()
        expect(alert).to_contain_text("complete report ID")
        expect(page).to_have_url(base + "/verify")
    assert not lookups
    # Sign an in-memory test file with a disposable test key.
    sample = "%PDF-1.4 test fixture"
    record.update(page.evaluate("""async text => {
      const bytes = new TextEncoder().encode(text);
      const hex = b => Array.from(new Uint8Array(b), n => n.toString(16).padStart(2,'0')).join('');
      const keys = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
      return {
        sha256:hex(await crypto.subtle.digest('SHA-256',bytes)),
        key:hex(await crypto.subtle.exportKey('raw',keys.publicKey)),
        signature:hex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,bytes))
      };
    }""", sample))
    field.fill("https://zerograph.in/verify/" + report_id.upper() + "/?ref=sample")
    button("Check registry").click()
    heading = page.get_by_role("heading", level=2)
    expect(heading).to_contain_text("Current issued version")
    assert lookups == [report_id]
    picker = page.locator("input[type=file]")
    for text, result in [(sample, "Exact PDF match"), ("different", "File mismatch")]:
        picker.set_input_files(dict(name="report.pdf", mimeType="application/pdf", buffer=text.encode()))
        expect(page.get_by_text(result, exact=False)).to_be_visible()
    field.fill(other_id)
    expect(heading).to_have_count(0)
    expect(picker).to_have_count(0)
    button("Check registry").click()
    expect(alert).to_contain_text("Could not confirm")
    record.update(id=other_id, status="revoked")
    button("Check registry").click()
    expect(heading).to_contain_text("Revoked version")
    expect(alert).to_contain_text("Do not rely")
    page.set_viewport_size({"width": 320, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth") <= 320
    assert not errors, errors
    print("PASS registry links, edits, file checks, wrong ID, revocation and 320px layout")
    browser.close()
