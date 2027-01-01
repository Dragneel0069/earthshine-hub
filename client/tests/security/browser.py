"""Local browser and mail workflow against the throwaway Compose test stack."""

import shutil, secrets, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from accounts import UI, mail


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def register(page, label):
    email = label.lower() + secrets.token_hex(4) + "@example.test"
    password = secrets.token_urlsafe(18) + "A2#"
    page.goto(UI + "/signup")
    for selector, val in [
        ("firstName", label),
        ("lastName", "Tester"),
        ("company", "Coastal"),
        ("email", email),
        ("password", password),
    ]:
        page.locator("#" + selector).fill(val)
    page.wait_for_timeout(3100)
    button(page, "Create account").click()
    button(page, "Email a sign-in link").click()
    expect(page.get_by_role("heading", name="Check your inbox")).to_be_visible()
    page.goto(mail(email, "magiclink"))
    expect(page.get_by_role("heading", name="Create your organization")).to_be_visible(
        timeout=15000
    )
    return email


def test():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium"))
        owner = browser.new_page(
            viewport={"width": 1440, "height": 900}, service_workers="block"
        )
        editor = browser.new_page(
            viewport={"width": 390, "height": 844}, service_workers="block"
        )
        errors = []
        for pg in (owner, editor):
            pg.set_default_timeout(16000)
            pg.on("pageerror", lambda err: errors.append(str(err)))
            pg.route(
                "**/*",
                lambda r: (
                    r.continue_()
                    if r.request.url.startswith("http://127.0.0.1:")
                    else r.abort()
                ),
            )
        try:
            owner.goto(UI + "/contact?plan=Pilot")
            for key, val in [
                ("name", "Fixture contact"),
                ("company", "Fixture company"),
                ("email", "demo@example.test"),
            ]:
                owner.locator("input[name=" + key + "]").fill(val)
            owner.locator("textarea").fill("One factory reporting pilot")
            with owner.expect_response(
                lambda res: res.request.method == "POST"
                and res.url.endswith("/rpc/zg_contact")
            ) as result:
                button(owner, "Submit enquiry").click()
            assert result.value.ok, (result.value.status, result.value.text()[:220])
            expect(
                owner.get_by_text("Request received · Reference", exact=False)
            ).to_be_visible()
            print("PASS visitor submits a pilot enquiry and receives a reference")
            address = register(owner, "Owner")
            owner.get_by_label("Organization name").fill("Coastal Energy")
            button(owner, "Create workspace").click()
            expect(owner.locator(".zg-switch")).to_contain_text("Coastal Energy")
            button(owner, "Add activity").click()
            owner.get_by_label("Quantity").fill("1000")
            owner.get_by_label("Facility", exact=True).fill("Pune")
            button(owner.get_by_role("dialog"), "Add activity").click()
            expect(owner.locator(".zg-figure")).to_be_visible()
            owner.goto(UI + "/settings")
            expect(owner.get_by_role("heading", name="Team access")).to_be_visible()
            print("PASS verified signup, organization, draft and admin controls")
            owner.goto(UI + "/reports")
            button(owner, "Setup").click()
            owner.get_by_label("Water consumption (kL)", exact=True).fill("12")
            owner.get_by_label("Water source and calculation basis").fill("Synthetic water meter")
            button(owner, "Save reporting setup").click()
            expect(owner.get_by_text("Changes saved", exact=True)).to_be_visible()
            owner.reload()
            button(owner, "Setup").click()
            expect(owner.get_by_label("Water consumption (kL)", exact=True)).to_have_value("12")
            button(owner, "Partners").click()
            owner.get_by_label("Supplier requests CSV").set_input_files({
                "name": "requests.csv",
                "mimeType": "text/csv",
                "buffer": b"email,firm,topic\nfixture-supplier@example.test,Parts Company,April purchases\n",
            })
            expect(owner.get_by_text("Preview of 1 requests")).to_be_visible()
            button(owner, "Create supplier requests").click()
            expect(owner.get_by_role("status").filter(has_text="1 created")).to_be_visible()
            expect(owner.get_by_role("heading", name="Parts Company · Supplier · April purchases")).to_be_visible()
            print("PASS annual resource inputs persist and CSV supplier upload creates a request")
            owner.goto(UI + "/settings")
            owner.get_by_label("Monthly reminder inside the workspace").check()
            owner.get_by_label("Create a monthly inventory draft").check()
            button(owner, "Save schedule").click()
            expect(owner.get_by_text("Schedule saved", exact=True)).to_be_visible()
            button(owner, "Save recovery copy").click()
            owner.locator("summary").filter(has_text="manual ·").first.click()
            for label, marker in [
                ("Recovery JSON", b'"draft"'),
                ("Archive JSON", b"Pune"),
                ("Draft PDF", b"%PDF-"),
                ("Download monthly calendar reminder", b"FREQ=MONTHLY"),
            ]:
                with owner.expect_download() as file:
                    button(owner, label).click()
                blob = file.value.path().read_bytes()
                assert marker in blob
                print("PASS", label, len(blob), "bytes")
            owner.goto(UI + "/help")
            owner.get_by_label("Your question").fill(
                "How do I download this year's report?"
            )
            button(owner, "Send request").click()
            expect(
                owner.get_by_text("How do I download this year's report?", exact=True)
            ).to_be_visible()
            button(owner, "Refresh requests").click()
            owner.goto(UI + "/owner")
            expect(
                owner.get_by_text("Owner access required", exact=True)
            ).to_be_visible()
            owner.goto(UI + "/settings")
            expect(
                owner.get_by_label("Create a monthly inventory draft")
            ).to_be_checked()
            print(
                "PASS monthly schedule persisted, support history, private dashboard denied for ordinary administrator"
            )
            owner.context.grant_permissions(["clipboard-read", "clipboard-write"])
            owner.get_by_label("Teammate email").fill("cancel@example.test")
            button(owner, "Create invitation").click()
            button(owner, "Copy code").click()
            assert (
                owner.evaluate("navigator.clipboard.readText()")
                == owner.get_by_label("One-time code").input_value()
            )
            button(owner, "Hide code").click()
            expect(owner.get_by_label("One-time code")).to_have_count(0)
            button(owner, "Cancel invitation").click()
            button(owner, "Keep access").click()
            button(owner, "Cancel invitation").click()
            button(owner, "Confirm cancellation").click()
            expect(owner.get_by_text("cancel@example.test", exact=True)).to_have_count(
                0
            )
            print("PASS copy and hide invitation, keep access and confirm cancellation")
            peer = register(editor, "Editor")
            owner.get_by_label("Teammate email").fill(peer)
            button(owner, "Create invitation").click()
            ticket = owner.get_by_label("One-time code").input_value()
            editor.get_by_text("Join with an invitation code").click()
            editor.get_by_label("Invitation code", exact=True).fill(ticket)
            button(editor, "Join organization").click()
            expect(editor.locator(".zg-figure")).to_be_visible()
            assert button(editor, "Add activity").count() == 0
            editor.goto(UI + "/reports")
            expect(
                editor.get_by_text("Your account needs permission to generate reports.")
            ).to_be_visible()
            owner.reload()
            button(owner, "Make editor").click()
            expect(button(owner, "Make viewer")).to_be_visible()
            editor.reload()
            with editor.expect_download() as dl:
                button(editor, "Download activity CSV").click()
            assert "Grid electricity" in Path(dl.value.path()).read_text()
            if os.getenv("DENO_BIN"):
                from report_browser import reporting
                from reports import issuer

                with issuer():
                    reporting(owner, editor, register)
            editor.goto(UI + "/settings")
            expect(editor.get_by_text("Organization role · editor")).to_be_visible()
            assert editor.get_by_label("Teammate email").count() == 0
            assert editor.evaluate("document.body.scrollWidth") <= 390
            button(owner, "Make viewer").click()
            expect(button(owner, "Make editor")).to_be_visible()
            button(owner, "Revoke access").click()
            button(owner, "Keep access").click()
            button(owner, "Revoke access").click()
            button(owner, "Confirm revocation").click()
            expect(owner.get_by_text(peer, exact=True)).to_have_count(0)
            # Leave the session open to exercise the real membership refresh interval.
            expect(
                editor.get_by_role("heading", name="Create your organization")
            ).to_be_visible(timeout=60000)
            assert not editor.get_by_text("Coastal Energy", exact=True).count()
            print("PASS mobile invitation, viewer limits, editor export and revocation")
            owner.context.set_offline(True)
            expect(owner.get_by_role("alert")).to_contain_text(
                "verify organization membership"
            )
            assert not owner.get_by_text(peer, exact=True).count()
            owner.context.set_offline(False)
            expect(owner.get_by_role("heading", name="Team access")).to_be_visible()
            print("PASS cloud offline lock and access recheck")
            owner.goto(UI + "/reset-password")
            expect(
                owner.get_by_text("Your link is missing or expired.", exact=False)
            ).to_be_visible()
            owner.goto(UI + "/settings")
            button(owner, "Sign out").click()
            expect(owner.locator(".zg-switch")).to_contain_text("My inventory")
            expect(owner.locator(".zg-switch")).to_contain_text("This browser")
            expect(owner.get_by_text(peer, exact=True)).to_have_count(0)
            owner.locator(".zg-switch").click()
            owner.locator(".zg-option").filter(has_text="Demo workspace").click()
            expect(owner.locator(".zg-switch")).to_contain_text("Demo workspace")
            owner.get_by_role("link", name="Return to my inventory").click()
            expect(owner.locator(".zg-switch")).to_contain_text("My inventory")
            owner.goto(UI + "/forgot-password")
            owner.get_by_label("Account email").fill(address)
            button(owner, "Email reset link").click()
            expect(
                owner.get_by_text("If this address has an account", exact=False)
            ).to_be_visible()
            owner.goto(mail(address, "recovery"))
            password = secrets.token_urlsafe(16) + "2#A"
            owner.get_by_label("New password").fill(password)
            button(owner, "Save password").click()
            expect(owner.locator("#email")).to_be_visible()
            owner.locator("#email").fill(address)
            owner.locator("#password").fill(password)
            button(owner, "Sign in").click()
            expect(button(owner, "Email a sign-in link")).to_be_visible()
            assert not owner.locator(".zg-figure").count()
            button(owner, "Email a sign-in link").click()
            expect(
                owner.get_by_role("heading", name="Check your inbox")
            ).to_be_visible()
            owner.goto(mail(address, "magiclink"))
            expect(owner.locator(".zg-switch")).to_contain_text("Coastal Energy")
            assert not errors, errors
            print(
                "PASS logout, reset-link requirement, mail recovery, password change and new sign-in"
            )
        except Exception:
            for pg in (owner, editor):
                print(
                    "Page state",
                    pg.url.split("?")[0].split("#")[0],
                    pg.locator("h1,h2,[role=alert]").all_text_contents()[:8],
                )
            print("Runtime errors", errors[:2])
            print(
                "Controls",
                owner.locator(".rp button,[data-sonner-toast]").all_text_contents()[
                    :15
                ],
                editor.locator(".rp button,[data-sonner-toast]").all_text_contents()[
                    :15
                ],
            )
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    test()
