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
