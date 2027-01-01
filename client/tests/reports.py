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
    if sys.argv[1] != "live":
        button("Setup").click()
        pg.get_by_text("Calculate market-based Scope 2 for purchased electricity").click()
        pg.get_by_label("Contractually matched electricity").fill("500000")
        pg.get_by_label("Contractual factor", exact=False).fill("0.1")
        pg.get_by_label("Factor for unmatched electricity").fill("0.5")
        pg.get_by_label("Instruments, factor sources and eligibility").fill("Synthetic contract and residual factors")
        button("Apply market-based total and basis").click()
        total = sum(r["quantity"] for r in result["pack"]["rows"] if r["factor"]["scope"] == 2)
        market = (500000 * 0.1 + (total - 500000) * 0.5) / 1000
        assert float(pg.get_by_label("Market-based Scope 2 in tCO₂e").input_value()) == market

        pg.get_by_label("Renewable energy consumed (GJ)", exact=True).fill("0")
        pg.get_by_label("Non-renewable energy consumed (GJ)", exact=True).fill("40")
        expect(button("Apply to this draft")).to_be_disabled()
        pg.get_by_label("Energy source and calculation basis").fill("Synthetic meter readings")
        fits()
        button("Apply to this draft").click()
        with pg.expect_download() as d:
            button("Download detailed draft").click()
        assert Path(d.value.path()).read_bytes().startswith(b"%PDF")
        button("Disclosures").click()
        with pg.expect_download() as f:
            button("Export inventory JSON").click()
        updated = json.loads(Path(f.value.path()).read_text())
        values = {row[1]: row[2] for row in updated["disclosures"]}
        assert float(values["Market-based alternative"]) == market
        assert values["Total energy consumed"] == "40"
        assert values["Renewable share"] == "0"
        year = updated["pack"]["year"]
        annual = f"<x:startDate>{year}-04-01</x:startDate><x:endDate>{year+1}-03-31</x:endDate>"
        prior = f"<x:startDate>{year-1}-04-01</x:startDate><x:endDate>{year}-03-31</x:endDate>"
        identifier = '<x:identifier scheme="urn:entity">Fixture</x:identifier>'
        def context(id, dates, segment=""):
            return f'<x:context id="{id}"><x:entity>{identifier}{segment}</x:entity><x:period>{dates}</x:period></x:context>'
        filing = f"""<x:xbrl xmlns:x="http://www.xbrl.org/2003/instance" xmlns:b="urn:fixture">
            {context("annual", annual)}
            {context("prior", prior)}
            {context("segmented", annual, "<x:segment><b:Facility>Pune</b:Facility></x:segment>")}
            <x:unit id="energy"><x:measure>b:GJ</x:measure></x:unit>
            <b:Energy contextRef="annual" unitRef="energy" decimals="0">40</b:Energy>
            <b:Renewable contextRef="annual" unitRef="energy" decimals="INF">0</b:Renewable>
            <b:Renewable contextRef="annual" unitRef="energy" decimals="INF">1</b:Renewable>
            <b:PriorValue contextRef="prior" unitRef="energy" decimals="0">30</b:PriorValue>
            <b:PlantValue contextRef="segmented" unitRef="energy" decimals="0">10</b:PlantValue>
        </x:xbrl>"""
        pg.get_by_label("XBRL instance file").set_input_files({
            "name": "fixture.xbrl",
            "mimeType": "application/xml",
            "buffer": filing.encode(),
        })
        filing_context = pg.get_by_label("Filing entity and context")
        filing_context.select_option("annual")
        assert filing_context.locator("option").count() == 2
        pg.get_by_label("ZeroGraph disclosure").select_option(label="Total energy consumed (GJ) · BRSR P6 E1")
        concepts = pg.get_by_label("XBRL concept and unit")
        assert concepts.locator("option", has_text="repeated fact").evaluate("option => option.disabled")
        concepts.select_option(label="b:Energy · b:GJ")
        expect(button("Compare values")).to_be_disabled()
        pg.get_by_role("checkbox", name="I checked that the entity").check()
        button("Compare values").click()
        expect(pg.get_by_role("cell", name="Exact match")).to_be_visible()
        with pg.expect_download() as f:
            button("Download filing check CSV").click()
        exported = Path(f.value.path()).read_text()
        assert "Fixture,annual,urn:fixture,b:Energy,40,b:GJ,0,Exact match" in exported
        fits()
        pg.get_by_label("XBRL instance file").set_input_files({
            "name": "unsupported.xml",
            "mimeType": "application/xml",
            "buffer": b"<!DOCTYPE xml><xml/>",
        })
        expect(pg.get_by_text("without DTD or entity declarations", exact=False)).to_be_visible()
        expect(pg.get_by_role("cell", name="Exact match")).to_have_count(0)
        print("PASS local XBRL filing comparison, annual context filtering, duplicate detection and CSV", flush=True)
        print("PASS market-based electricity and resource disclosure workflows", flush=True)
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
