"""Public pages only. No organization records or email are created."""

from playwright.sync_api import sync_playwright, expect
import shutil, sys, json, re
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
    if sys.argv[1] != "live":
        button("Setup").click()
        pg.get_by_text("Reconcile certificates and power purchase agreements", exact=True).click()
        button("Add electricity instrument").click()
        pg.get_by_label("Certificate or agreement reference").fill("SYNTHETIC-REC-01")
        pg.get_by_label("Matched facility").select_option(index=1)
        pg.get_by_label("Eligible electricity (kWh)").fill("1000")
        pg.get_by_label("Instrument factor (kg CO₂e/kWh)").fill("0")
        pg.get_by_label("Vintage, market, retirement and factor evidence").fill("Synthetic retired certificate")
        pg.get_by_role("checkbox", name="I reviewed this instrument").check()
        pg.get_by_label("Unmatched electricity factor (kg CO₂e/kWh)").fill("0.5")
        pg.get_by_label("Residual mix or fallback source").fill("Synthetic residual source")
        button("Calculate electricity reconciliation").click()
        expect(pg.get_by_text("1,000 kWh matched", exact=False)).to_be_visible()
        with pg.expect_download() as f:
            button("Download electricity register").click()
        assert "SYNTHETIC-REC-01" in Path(f.value.path()).read_text()
        button("Apply reconciled Scope 2 total").click()
        expect(pg.get_by_label("Scope 2 instruments and market method")).to_have_value(
            re.compile("SYNTHETIC-REC-01")
        )
        print("PASS certificate reconciliation, register export and explicit application", flush=True)
        button("Products").click()
        pcf = pg.locator("section").filter(has=pg.get_by_role("heading", name="Cradle-to-gate product footprint"))
        for label, value in [
            ("Product name", "Steel fitting"),
            ("Production installation", "Pune"),
            ("Usable batch output", "10"),
            ("Product output unit", "pieces"),
            ("Boundary and exclusions", "Cradle to factory gate"),
            ("Input or process", "Steel"),
            ("Input quantity", "40"),
            ("Input unit", "kg"),
            ("kg CO₂e per input unit", "2"),
            ("Factor source and year", "Synthetic steel factor 2025"),
        ]:
            pcf.get_by_label(label, exact=True).fill(value)
        button("Calculate product footprint").click()
        expect(pcf.get_by_role("status")).to_contain_text("80 kg CO₂e per batch · 8 kg CO₂e per pieces")
        with pg.expect_download() as f:
            button("Download product footprint CSV").click()
        assert "Synthetic steel factor 2025,80,80,8" in Path(f.value.path()).read_text()
        button("Save product draft").click()
        cbam = pg.locator("section").filter(has=pg.get_by_role("heading", name="CBAM shipment preparation"))
        for label, value in [
            ("CBAM production installation or supplier", "Pune"),
            ("CBAM goods description", "Steel pipe"),
            ("CN code", "73063080"),
            ("Shipment date", str(result["pack"]["year"]) + "-04-30"),
            ("Net shipment mass (tonnes)", "10"),
            ("Direct embedded intensity (tCO₂e/t)", "2"),
            ("Operator report or official default reference", "Fixture report, synthetic values"),
        ]:
            cbam.get_by_label(label, exact=True).fill(value)
        button("Calculate shipment emissions").click()
        expect(cbam.get_by_role("status")).to_contain_text("20 tCO₂e embedded")
        with pg.expect_download() as f:
            button("Download CBAM shipment worksheet").click()
        assert "Preparation draft" in Path(f.value.path()).read_text()
        fits()
        button("Assessments").click()
        button("Add climate risk").click()
        pg.get_by_label("Risk description").fill("Flood disruption")
        pg.get_by_label("Risk owner").fill("Operations")
        pg.get_by_label("Evidence and scoring rationale").fill("Synthetic risk survey")
        pg.get_by_label("Likelihood").select_option("4")
        pg.get_by_label("Severity").select_option("5")
        expect(pg.get_by_text("Screening score 20 of 25")).to_be_visible()
        with pg.expect_download() as f:
            button("Download climate risk CSV").click()
        assert "Flood disruption" in Path(f.value.path()).read_text()
        pg.get_by_label("Assessment register").select_option("material")
        button("Add materiality topic").click()
        pg.get_by_label("Impact materiality").select_option("4")
        expect(pg.get_by_text("Flagged for materiality review")).to_be_visible()
        button("Disclosures").click()
        pg.get_by_text("Employee wellbeing and safety", exact=True).click()
        pg.get_by_label("Current year spending on wellbeing as a share of revenue").fill("1.2")
        pg.get_by_label("Source for spending on wellbeing as a share of revenue").fill("Synthetic cost register")
        with pg.expect_download() as f:
            button("Download additional BRSR indicators").click()
        assert "1.2,,Synthetic cost register" in Path(f.value.path()).read_text()
        visit("/demo/plan")
        button("Add reduction project").click()
        for label, value in [
            ("Project name", "Efficient chiller"),
            ("Project owner", "Facilities"),
            ("Upfront investment (INR)", "1000"),
            ("Annual operating cost (INR)", "100"),
            ("Annual gross savings (INR)", "700"),
            ("Expected annual avoidance (tCO₂e)", "9"),
            ("Assumptions and measurement basis", "Synthetic comparison"),
        ]:
            pg.get_by_label(label, exact=True).fill(value)
        pg.get_by_label("Project status").select_option("Approved")
        button("Calculate reduction roadmap").click()
        expect(pg.get_by_role("table", name="Project economics and results")).to_contain_text("Efficient chiller")
        expect(pg.get_by_role("table", name="Project economics and results")).to_contain_text("-40%")
        fits()
        print("PASS product footprint, CBAM shipment, risk, materiality, BRSR and reduction workpapers", flush=True)
        planner = pg.locator("section").filter(has=pg.get_by_role("heading", name="Science-based target planning"))
        for label, value in [
            ("Target FY start year", str(result["pack"]["year"] + 5)),
            ("Covered baseline emissions (tCO₂e)", "300"),
            ("Absolute reduction (%)", "40"),
            ("SBTi standard, version and pathway reference", "Synthetic planning criteria"),
            ("Target boundary, exclusions and restatement policy", "Selected operations with synthetic exclusion"),
        ]:
            planner.get_by_label(label, exact=True).fill(value)
        button("Calculate target pathway").click()
        expect(planner.get_by_role("status")).to_contain_text("180 tCO₂e target ceiling")
        pathway = planner.get_by_role("table", name="Annual absolute target pathway")
        expect(pathway.get_by_role("row")).to_have_count(7)
        with pg.expect_download() as f:
            button("Download target pathway CSV").click()
        assert "Planning draft" in Path(f.value.path()).read_text()
        benchmark = pg.locator("section").filter(has=pg.get_by_role("heading", name="Industry intensity benchmark"))
        for label, value in [
            ("Total physical output", "1000"),
            ("Physical output unit", "units"),
            ("Reference intensity (tCO₂e per output unit)", "1.2"),
            ("Benchmark source, year and boundary", "Synthetic comparator for the same reporting boundary"),
        ]:
            benchmark.get_by_label(label, exact=True).fill(value)
        expect(button("Compare intensity benchmark")).to_be_disabled()
        benchmark.get_by_role("checkbox").check()
        button("Compare intensity benchmark").click()
        expect(benchmark.get_by_role("status")).to_contain_text("Reference 1.2 tCO₂e / units")
        with pg.expect_download() as f:
            button("Download benchmark comparison").click()
        assert "Synthetic comparator" in Path(f.value.path()).read_text()
        fits()
        print("PASS target pathway and industry benchmark confirmation, calculated results and CSV exports", flush=True)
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
