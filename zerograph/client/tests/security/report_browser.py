"""Playwright checks for signed documents on the local test stack."""

from accounts import UI
from playwright.sync_api import expect
from pathlib import Path
from zipfile import ZipFile


def button(pg, name):
    return pg.get_by_role("button", name=name, exact=True)


def reporting(owner, editor, register):
    button(editor, "Setup").click()
    editor.get_by_label("Industry").fill("Services")
    for t in editor.locator(".rp textarea").all():
        t.fill("Inventory limited to a single test meter")
    button(editor, "Use recorded months").click()
    button(editor, "Save reporting setup").click()
    expect(button(editor, "Download detailed draft")).to_be_visible(timeout=13000)
    button(editor, "Evidence").click()
    editor.locator("input[type=file]").set_input_files(
        dict(name="receipt.pdf", mimeType="application/pdf", buffer=b"%PDF-test")
    )
    button(editor, "Save evidence").click()
    expect(button(editor, "Download receipt.pdf")).to_be_visible(timeout=8000)
    button(editor, "Disclosures").click()
    with editor.expect_download() as download:
        button(editor, "Download disclosure CSV").click()
    assert "BRSR P6 E7" in Path(download.value.path()).read_text()
    button(editor, "Approval").click()
    if button(editor, "Submit for approval").is_disabled():
        print("Open checks", editor.locator(".rp-list").all_text_contents())
    button(editor, "Submit for approval").click()
    expect(button(editor, "Review frozen inventory")).to_be_visible(timeout=8000)
    assert editor.evaluate("document.body.scrollWidth") <= 390
    owner.goto(UI + "/reports")
    button(owner, "Approval").click()
    button(owner, "Review frozen inventory").click()
    with owner.expect_download() as draft:
        button(owner, "Review PDF").click()
    assert Path(draft.value.path()).read_bytes().startswith(b"%PDF-")
    with owner.expect_download() as frozen:
        button(owner, "Frozen JSON").click()
    assert "receipt.pdf" in Path(frozen.value.path()).read_text()
    button(owner, "Close review").click()
    button(owner, "Review frozen inventory").click()
    with owner.expect_download() as f:
        button(owner, "receipt.pdf").click()
    assert Path(f.value.path()).read_bytes() == b"%PDF-test"
    owner.get_by_label("I reviewed the frozen inventory").check()
    button(owner, "Approve and issue PDF").click()
    expect(button(owner, "Download original PDF")).to_be_visible(timeout=14000)
    with owner.expect_download() as pdf:
        button(owner, "Download original PDF").click()
    data = Path(pdf.value.path()).read_bytes()
    button(owner, "Review frozen inventory").click()
    with owner.expect_download() as archive:
        button(owner, "Download audit ZIP").click()
    with ZipFile(archive.value.path()) as z:
        assert z.read("original.pdf") == data
        assert (
            z.read(next(n for n in z.namelist() if n.startswith("evidence/")))
            == b"%PDF-test"
        )
        assert "BRSR P6 E7" in z.read("disclosures.csv").decode()
        assert "receipt.pdf" in z.read("inventory.json").decode()
    owner.get_by_role("link", name="Check status and file").click()
    expect(owner.get_by_text("Current issued version")).to_be_visible(timeout=10000)

    owner.get_by_text("Signature details", exact=True).click()
    with owner.expect_download() as record:
        button(owner, "Download verification record").click()
    assert "sha256" in Path(record.value.path()).read_text()
    print("PASS verification record download")

    def verify(binary):
        owner.locator("input[type=file]").set_input_files(
            dict(name="signed.pdf", mimeType="application/pdf", buffer=binary)
        )

    verify(data)
    expect(owner.get_by_text("Exact PDF match", exact=False)).to_be_visible()
    verify(data + b"bad")
    expect(owner.get_by_text("File mismatch", exact=False)).to_be_visible()
    partner = owner.context.browser.new_page(
        viewport={"width": 390, "height": 844}, service_workers="block"
    )
    partner.route(
        "**/*",
        lambda r: (
            r.continue_()
            if r.request.url.startswith("http://127.0.0.1:")
            else r.abort()
        ),
    )
    partner.set_default_timeout(14000)
    email = register(partner, "Partner")
    owner.goto(UI + "/reports")
    button(owner, "Partners").click()
    owner.get_by_label("Request type").select_option("audit")
    owner.get_by_label("Recipient email").fill(email)
    owner.get_by_label("External organization").fill("External Review")
    owner.get_by_label("Engagement scope").fill("Review supporting documents")
    owner.get_by_label("I authorize access").check()
    button(owner, "Create request").click()
    expect(button(owner, "Withdraw request")).to_be_visible()
    partner.get_by_role("link", name="Open supplier or auditor inbox").click()
    with partner.expect_download() as evidence:
        button(partner, "Download original PDF").click()
    assert Path(evidence.value.path()).read_bytes() == data
    partner.get_by_label("Findings and limitations").fill("Check the meter reference")
    partner.locator("input[type=file]").set_input_files(
        dict(name="review.pdf", mimeType="application/pdf", buffer=b"%PDF-review")
    )
    partner.get_by_label("I am authorized").check()
    button(partner, "Submit response").click()
    expect(partner.get_by_text("Response submitted", exact=False)).to_be_visible()
    assert partner.evaluate("document.body.scrollWidth") <= 390
    owner.reload()
    button(owner, "Partners").click()
    expect(button(owner, "Download response document")).to_be_visible()
    with owner.expect_download() as response:
        button(owner, "Download response document").click()
    assert Path(response.value.path()).read_bytes() == b"%PDF-review"
    button(owner, "Withdraw request").click()
    expect(button(owner, "Withdraw request")).to_have_count(0)
    partner.reload()
    expect(partner.get_by_text("No open requests", exact=False)).to_be_visible()

    button(owner, "Approval").click()
    owner.get_by_text("Revoke this report", exact=True).click()
    owner.get_by_label("Reason for decision").fill("Correction to the test meter")
    button(owner, "Confirm revocation").click()
    expect(button(owner, "Confirm revocation")).to_have_count(0)
    expect(owner.get_by_text("Revoked", exact=False).first).to_be_visible()
    print("PASS revocation after reviewer withdrawal")
    print("PASS private audit ZIP, invited reviewer, response and withdrawal")
    editor.reload()
    button(editor, "Approval").click()
    button(editor, "Submit for approval").click()
    expect(button(editor, "Awaiting review")).to_be_visible(timeout=10000)
    owner.reload()
    button(owner, "Approval").click()
    owner.get_by_text("Return for corrections", exact=True).click()
    owner.get_by_label("Reason for decision").fill("Please confirm activity units")
    button(owner, "Return version").click()
    expect(owner.get_by_text("Reason · Please confirm activity units")).to_be_visible(
        timeout=10000
    )
    print("PASS return a new version for corrections")
    button(owner, "Partners").click()
    for decision, result in [
        ("Decline", "Declined"),
        ("Import into Scope 3", "Imported into Scope 3"),
    ]:
        owner.get_by_label("Request type").select_option("supplier")
        owner.get_by_label("Recipient email").fill(email)
        owner.get_by_label("External organization").fill("Example Materials")
        owner.get_by_label("Requested activity").fill("Packaging " + decision)
        button(owner, "Create request").click()
        expect(button(owner, "Withdraw request")).to_have_count(1)
        partner.reload()
        date = partner.locator('input[name="date"]')
        date.fill(date.get_attribute("min"))
        for key, value in [
            ("site", "Pune"),
            ("unit", "kg"),
            ("quantity", "12"),
            ("source", "Sample supplier declaration 2025"),
            ("rate", "1.2"),
            ("note", "Weight from the packing list"),
        ]:
            partner.locator(f'[name="{key}"]').fill(value)
        partner.get_by_label("I am authorized").check()
        button(partner, "Submit response").click()
        category = partner.locator('select[name="category"]')
        assert category.evaluate("e => e.validity.valueMissing")
        category.select_option("1")
        partner.locator("input[type=file]").set_input_files(
            dict(name="packing.pdf", mimeType="application/pdf", buffer=b"%PDF-test")
        )
        button(partner, "Submit response").click()
        expect(partner.get_by_text("Response submitted", exact=False)).to_be_visible()
        owner.reload()
        button(owner, "Partners").click()
        button(owner, decision).click()
        expect(owner.get_by_text(result, exact=True)).to_be_visible()
        button(owner, "Withdraw request").click()
        expect(button(owner, "Withdraw request")).to_have_count(0)
    print("PASS supplier submission, decline and import into Scope 3")
    partner.close()
    owner.goto(UI + "/settings")
    print(
        "PASS mobile setup, private upload, disclosure CSV, two-person approval, original PDF and tampered copy"
    )
