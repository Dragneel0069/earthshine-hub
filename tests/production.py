"""Read-only checks of public ZeroGraph routes, privacy disclosures and response headers."""

import re
import shutil

from playwright.sync_api import expect, sync_playwright

origin = "https://zerograph.in"
pages = {
    "/": "Measure your footprint.",
    "/privacy": "Privacy Policy",
    "/terms": "Terms of Service",
    "/security": "Control who",
    "/billing": "ZeroGraph Business",
}


def check_headers(path, headers):
    hsts = headers.get("strict-transport-security", "")
    assert re.search(r"\bmax-age=[1-9]\d*\b", hsts, re.I), (path, "HSTS")
    assert headers.get("x-content-type-options") == "nosniff", (path, "MIME sniffing")
    assert headers.get("referrer-policy") in {
        "no-referrer", "same-origin", "strict-origin", "strict-origin-when-cross-origin"
    }, (path, "referrer policy")
    csp = headers.get("content-security-policy", "")
    if not csp:
        print(f"::warning::{path} has no Content-Security-Policy header")
    if "frame-ancestors" not in csp and headers.get("x-frame-options", "").upper() not in {
        "DENY", "SAMEORIGIN"
    }:
        print(f"::warning::{path} has no framing restriction header")


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(service_workers="block")
    for path, heading in pages.items():
        response = page.goto(origin + path, wait_until="domcontentloaded")
        assert response.status == 200 and response.url == origin + path, path
        check_headers(path, response.headers)
        expect(page.locator("h1").first).to_contain_text(heading, timeout=20000)
        if path == "/privacy":
            for disclosure in (
                "local storage", "Supabase", "Razorpay", "uploaded evidence",
                "request access to or deletion", "For privacy questions"
            ):
                expect(page.locator("body")).to_contain_text(disclosure)
        if path == "/billing":
            status = page.get_by_role("heading", name=re.compile(
                "Sign in to subscribe|Checkout isn’t available yet|We couldn’t verify billing"
            ))
            message = status.inner_text(timeout=20000)
            print("Billing availability", message)
            assert message != "We couldn’t verify billing"
            if message == "Checkout isn’t available yet":
                print("::warning::Business checkout is disabled")
        print("PASS", path, heading)
    for alias in ("www.zerograph.in", "earthshine-hub.lovable.app"):
        response = page.goto(f"https://{alias}/", wait_until="domcontentloaded")
        assert response.status == 200 and response.url == origin + "/", (
            alias, response.status, response.url
        )
        assert response.request.redirected_from, f"Missing HTTP redirect for {alias}"
        expect(page.locator("h1").first).to_contain_text(pages["/"], timeout=20000)
        print(f"PASS {alias} redirects to {origin}")
    browser.close()
