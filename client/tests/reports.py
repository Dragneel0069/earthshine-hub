"""Public pages only. No organization records or email are created."""

from playwright.sync_api import sync_playwright, expect
import shutil, sys, json
from pathlib import Path

base = (
    "https://zerograph.in"
    if sys.argv[1] == "live"
    else "http://127.0.0.1:" + sys.argv[1]
)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=shutil.which("chromium"))
    pg = b.new_page(service_workers="block", viewport={"width": 375, "height": 865})
    pg.set_default_timeout(35000)
    expect.set_options(timeout=20000)
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))

    def button(name):
        return pg.get_by_role("button", name=name, exact=True)

    def visit(route):
        pg.goto(base + route, wait_until="domcontentloaded")
        expect(pg.locator("h1").first).to_be_visible()

    def fits():
        for width in (320, 390, 1366):
            pg.set_viewport_size({"width": width, "height": 830})
            pg.wait_for_timeout(120)
            assert pg.evaluate("document.body.scrollWidth") <= width, (
                pg.url,
                width,
                pg.evaluate("document.body.scrollWidth"),
            )

    visit("/demo/reports")
    expect(pg.get_by_text("72 / 72", exact=True)).to_be_visible()
    fits()
    with pg.expect_download() as d:
        button("Download detailed draft").click()
    content = Path(d.value.path()).read_bytes()
    assert content.startswith(b"%PDF") and len(content) > 20000
    for name in ["Setup", "Evidence", "Approval", "Partners", "Disclosures"]:
        button(name).click()
        fits()
    with pg.expect_download() as f:
        button("Export inventory JSON").click()
    result = json.loads(Path(f.value.path()).read_text())
    assert result["status"] == "sample" and len(result["pack"]["rows"]) == 72
    assert abs(sum(row["kg"] for row in result["pack"]["rows"]) - 1193920.82724) < 1e-5
    assert all(row["proof"]["kind"] == "estimate" for row in result["pack"]["rows"])
    print(
        "PASS demo and disclosure views, detailed PDF and 72-row JSON reconciliation",
        flush=True,
    )
    visit("/verify")
    pg.get_by_label("Report ID").fill("bad-id")
    button("Check registry").click()
    expect(pg.get_by_role("alert")).to_contain_text("complete report ID")
    pg.get_by_label("Report ID").fill("00000000-0000-4000-8000-000000000000")
    button("Check registry").click()
    expect(pg.get_by_role("alert")).to_contain_text("No issued document")
    fits()
    visit("/exchange")
    expect(pg.get_by_text("Invited to contribute?")).to_be_visible()
    fits()
    pg.get_by_role("link", name="Apply as a verification partner").click()
    expect(pg.locator("select[name=topic]")).to_have_value("Verification partnership")
    assert not errors, errors
    print(
        "PASS public registry, unknown ID, partner onboarding and 320/390/1366 layouts"
    )
    b.close()
