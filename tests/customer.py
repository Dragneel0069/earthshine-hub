"""Customer journeys on the public site or a local production build.

python tests/customer.py live evidence-directory landing demo reports inventory forms links mobile inputs empty provider public routes tabs
Only isolated browser storage is changed. Native email navigation is captured
before dispatch. Payments and identity-provider consent are never completed.
"""

import csv, json, re, shutil, sys, traceback
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, urljoin
from playwright.sync_api import sync_playwright, expect

target, result, *names = sys.argv[1:]
base = (
    "https://zerograph.in"
    if target == "live"
    else "http://127.0.0.1:" + str(int(target))
)
folder = Path(result)
folder.mkdir(exist_ok=True, parents=True)
expect.set_options(timeout=7500)
failures = []


def save(action, output, passed=True, shot=False, source=None, blocked=False):
    global count
    count += 1
    capture = ""
    if shot:
        capture = f"{suite}-{count:03}.jpg"
        page.wait_for_timeout(165)
        page.screenshot(path=str(folder / capture), quality=78, timeout=12000)
    row = dict(
        n=count,
        suite=suite,
        at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        site=base,
        path=source or urlsplit(page.url).path,
        action=action,
        result=str(output),
        status="BLOCKED" if blocked else "PASS" if passed else "FAIL",
        screen=capture,
    )
    with (folder / (suite + ".jsonl")).open("a") as f:
        print(json.dumps(row, ensure_ascii=False), file=f)
    print(suite, count, row["status"], action, str(output)[:126], flush=True)
    if not passed:
        failures.append(row)


def check(ok, action, output, shot=False):
    save(action, output, bool(ok), shot or not ok)


def visit(path):
    response = page.goto(base + path, wait_until="domcontentloaded", timeout=45000)
    assert response.ok, (path, response.status)
    page.locator("h1:visible,main:visible,form:visible").first.wait_for()
    if path.startswith("/demo") or path in [
        "/dashboard",
        "/calculator",
        "/reports",
        "/activity",
        "/data-import",
        "/settings",
        "/help",
    ]:
        css(".zg-main h1").wait_for()
    page.wait_for_timeout(130)


def button(name, parent=None):
    return (parent or page).get_by_role("button", name=name, exact=True)


def link(name, parent=None):
    return (parent or page).get_by_role("link", name=name, exact=True)


def lab(name):
    if name in [
        "Activity type",
        "Financial year",
        "Scope",
        "I'm interested in",
        "Filter scope",
        "Breakdown by",
        "Chart interval",
    ]:
        return page.get_by_role("combobox", name=name, exact=True)
    return page.get_by_label(name, exact=name != "Quantity")


def css(sel):
    return page.locator(sel)


def txt(sel):
    return " ".join(css(sel).first.inner_text().split())


def click(el):
    global last
    if isinstance(el, str):
        el = button(el)
    last = el.get_attribute("aria-label") or el.inner_text()[:100].strip()
    path = urlsplit(el.page.url).path
    label = last or el.evaluate("e=>e.closest('label')?.innerText||e.tagName")
    el.click()
    with (folder / (suite + ".clicks")).open("a") as f:
        print(
            json.dumps(
                {
                    "at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                    "suite": suite,
                    "path": path,
                    "action": label.strip()[:155],
                    "to": urlsplit(el.page.url).path,
                },
                ensure_ascii=False,
            ),
            file=f,
        )


def jump(el, expected=None, shot=False):
    href = el.get_attribute("href")
    label = el.get_attribute("aria-label") or el.inner_text()
    before = urlsplit(page.url).path
    dest = urljoin(page.url, expected or href)
    click(el)
    page.wait_for_timeout(350)
    page.get_by_role("heading").first.wait_for()
    url = urlsplit(page.url)
    h = (
        txt("h1:visible")
        if css("h1:visible").count()
        else page.get_by_role("heading").first.inner_text()
    )
    ok = page.url == dest and h not in ["404", "Something went wrong"]
    if url.fragment:
        anchor = css("#" + url.fragment)
        if not anchor.count() and css("#solutions").count():
            anchor = css("#solutions")
        ok = (
            ok
            and bool(anchor.count())
            and anchor.first.evaluate(
                "e=>e.getBoundingClientRect().top<innerHeight && e.getBoundingClientRect().bottom>0"
            )
        )
    save(
        "Open " + " ".join(label.split())[:85],
        page.url.removeprefix(base) + " · " + h,
        ok,
        shot or not ok,
        before,
    )


def download(btn, ext, marker=None, title=None):
    with page.expect_download(timeout=30000) as ticket:
        click(btn)
    file = ticket.value
    data = file.path().read_bytes()
    name = title or file.suggested_filename
    (folder / name).write_bytes(data)
    valid = (
        len(data) > 0 and name.lower().endswith(ext) and (not marker or marker in data)
    )
    check(valid, last, f"{name} · {len(data):,} bytes")
    return folder / name


def landing():
    visit("/")
    save("Open homepage", txt("h1"), shot=True)
    for idx in range(7):
        el = css(".lp-years button").nth(idx)
        year = el.get_attribute("aria-label")
        click(el)
        val = lab("Electricity financial year").input_value()
        detail = txt(".lp-grid-detail")
        check(
            val == str(2019 + idx) and year.split(", ")[1] in detail,
            year,
            detail,
            idx == 5,
        )
    click("Preview fictional dashboard")
    expect(css(".lp-metric-value").first).to_contain_text("1,193.9")
    save(last, txt(".lp-metrics"), shot=True)
    for i in [1, 2, 3, 0]:
        el = css(".lp-metrics button").nth(i)
        click(el)
        check(
            el.get_attribute("aria-pressed") == "true",
            txt(".lp-metrics button:nth-child(%d)" % (i + 1)),
            txt(".lp-trend h3") + " · " + txt(".lp-ring"),
        )
    for i in range(3):
        el = css(".lp-split button").nth(i)
        click(el)
        check(el.get_attribute("aria-pressed") == "true", last, txt(".lp-ring"))
    for period, n in [("Quarterly", 4), ("Monthly", 12)]:
        click(period)
        bars = css(".lp-plot button")
        check(bars.count() == n, period, f"{bars.count()} bars")
        for i in range(n):
            click(bars.nth(i))
            check(
                "tCO₂e" in txt(".lp-plot strong"),
                period + " " + str(i + 1),
                txt(".lp-plot strong"),
                i == 0,
            )
    lab("Demo financial year").select_option("1")
    check("1,193.9" not in txt(".lp-metric-value"), "Previous year", txt(".lp-metrics"))
    click("Back to CEA data")
    save(last, txt(".lp-reference h2"))
    jump(link("Try your bill"))
    field = lab("Monthly electricity consumption")
    for val, expected in [
        ("", ""),
        ("-2", ""),
        ("0", ""),
        ("1000", "675 kg"),
        ("1250.5", "844.0875 kg"),
    ]:
        field.fill(val)
        check(
            button("Continue in calculator").is_enabled() == bool(expected)
            and expected in txt(".lp-output"),
            "Enter " + (val or "blank") + " kWh",
            txt(".lp-output"),
            val in ("-2", "1250.5"),
        )
    lab("Electricity financial year").select_option("2024")
    click("Continue in calculator")
    expect(lab("Activity type")).to_have_value("grid")
    check(
        lab("Quantity").input_value() == "1250.5" and "887.855" in txt(".zg-result"),
        last,
        txt(".zg-result"),
        True,
    )
    visit("/#report")
    click("Preview sample PDF")
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    save(last, txt("dialog h3"), shot=True)
    download(button("Download PDF", dialog), "pdf", b"%PDF-", "Sample-preview.pdf")
    click("Close preview")
    check(not dialog.is_visible(), last, "Dialog visible = " + str(dialog.is_visible()))
    download("Download PDF", "pdf", b"%PDF-", "Sample-direct.pdf")
    for i, expected in enumerate(["diesel", "grid", "freight", "lpg", "grid"]):
        click(css(".lp-tabs button").nth(i))
        name = last
        dest = css(".lp-industry a")
        save(name, txt(".lp-industry h3") + " · " + dest.inner_text(), shot=i == 2)
        jump(dest)
        check(
            lab("Activity type").input_value() == expected,
            name + " activity",
            txt(".zg-result"),
        )
        page.go_back(wait_until="domcontentloaded")
    visit("/pricing")
    for el in css("summary").all():
        click(el)
        q = last
        answer = txt("details[open] p")
        check(bool(answer), q, answer)
        click(el)
        check(
            css("details[open]").count() == 0,
            "Collapse " + q,
            "Open answers = " + str(css("details[open]").count()),
        )
    jump(link("View Business plan"))
    expect(page.get_by_role("heading", name="ZeroGraph Business")).to_be_visible()
    expect(page.get_by_text("Checking payment options…")).to_have_count(
        0, timeout=18000
    )
    save(
        "Business checkout",
        txt("main"),
        shot=True,
        blocked=button("Check again").count() > 0,
    )
    if button("Check again").count():
        click("Check again")
        page.wait_for_timeout(1100)
        save("Check again", txt("main h2"))
        jump(link("Contact us about Business"))
        check(
            lab("I'm interested in").input_value() == "Business subscription",
            "Enquiry topic",
            css("form select").input_value(),
        )
    visit("/methodology")
    for v in lab("Factor financial year").locator("option").all():
        y = v.get_attribute("value")
        lab("Factor financial year").select_option(y)
        check(
            lab("Electricity financial year").input_value() == y,
            "Factor library · " + y,
            txt(".lp-table tbody tr"),
            y == "2026",
        )
    page.set_viewport_size({"width": 390, "height": 844})
    visit("/")
    click("Open menu")
    click("Close menu")
    check(button("Open menu").is_visible(), "Open and close mobile menu", "Closed")
    for item in ["Product", "Solutions", "Resources"]:
        click("Open menu")
        click(item)
        save("Open " + item, txt(".lp-drop > div"), shot=item == "Resources")
        jump(css(".lp-drop > div a").last)
        visit("/")


def forms():
    visit("/contact")
    click("Prepare email")
    message = css("form input:invalid").first.evaluate("el=>el.validationMessage")
    check(bool(message), "Submit empty enquiry", message, True)
    for key, val in [
        ("name", "Priya Kumar"),
        ("company", "Example Textiles"),
        ("email", "priya@example.org"),
    ]:
        css(f"input[name={key}]").fill(val)
    css("textarea").fill("Please explain inventory review & evidence for one facility.")
    topic = css("form select")
    for i, subject in enumerate(topic.locator("option").all_text_contents()):
        topic.select_option(index=i)
        click("Prepare email")
        draft = urlsplit(page.evaluate("window.mailDrafts.at(-1)"))
        args = parse_qs(draft.query)
        check(
            draft.path == "zerograph.in@gmail.com"
            and args.get("subject") == ["ZeroGraph · " + subject]
            and "review & evidence" in args["body"][0],
            subject,
            draft.path + " · " + args["subject"][0] + " · mail app handoff captured",
            i == 3,
        )
        click("Copy enquiry")
        text = page.evaluate("navigator.clipboard.readText()")
        check(subject in text and "Priya Kumar" in text, "Copy " + subject, text[:112])
    for path, btn in [
        ("/signup", "Create account"),
        ("/login", "Sign in"),
        ("/forgot-password", "Email reset link"),
    ]:
        visit(path)
        click(btn)
        msg = (
            css("form input:invalid").first.evaluate("el=>el.validationMessage")
            if css("form input:invalid").count()
            else txt("form")
        )
        check(
            bool(msg) and "wait a moment" not in msg and page.url == base + path,
            btn + " without details",
            msg,
            True,
        )
    visit("/reset-password")
    expect(
        page.get_by_text("Your link is missing or expired.", exact=False)
    ).to_be_visible()
    jump(link("Request a new link"))
    visit("/verify")
    for value, expected in [
        ("bad-id", "complete report ID"),
        ("00000000-0000-4000-8000-000000000000", "No issued document"),
    ]:
        lab("Report ID").fill(value)
        click("Check registry")
        expect(css("[role=alert]").first).to_contain_text(expected, timeout=15000)
        save("Check " + value, txt("[role=alert]"), shot=True)
    visit("/exchange")
    jump(link("Apply as a verification partner"))
    check(
        css("form select").input_value() == "Verification partnership",
        "Partner enquiry",
        css("form select").input_value(),
    )
    visit("/blog")
    for key, n in [("CSRD", 1), ("unknown term", 0), ("", 4)]:
        page.get_by_role("searchbox").fill(key)
        count = css(".lp-guide-grid article").count()
        check(count == n, "Search " + (key or "reset"), str(count) + " guides")
    visit("/quiz")
    for el in page.get_by_role("checkbox").all():
        click(el)
        save(
            "Tick " + el.locator("..").inner_text().split("\n")[0],
            txt(".lp-guide-note .lp-kicker"),
        )
    click("Clear checklist")
    check(css(":checked").count() == 0, "Clear checklist", txt(".lp-guide-note"))
    visit("/tools/industry")
    lab("Financial year").select_option("2025")
    for el in css("input[type=number]").all():
        el.fill("100")
        save(
            el.locator("..").inner_text(),
            el.locator("xpath=../..").locator("output").inner_text(),
        )
    save("Industrial subtotal", txt("#subtotal"), shot=True)
    click("Clear inputs")
    check(not css("output").count(), last, txt("#subtotal"))
    visit("/not-a-real-page")
    click("Go Back")
    expect(lab("Financial year")).to_be_visible()
    check(page.url.endswith("/tools/industry"), "Go Back", urlsplit(page.url).path)
    visit("/unknown")
    click("Go to Homepage")
    expect(button("Preview fictional dashboard")).to_be_visible()
    check(page.url == base + "/", last, txt("h1"))


def inventory():
    visit("/calculator")
    year = lab("Financial year")
    year.select_option("2025")
    lab("Quantity").fill("500")
    lab("Facility").fill("Pune")
    lab("Note or reference").fill("Invoice 34")
    save("500 kWh · FY 2025", txt(".zg-result"), shot=True)
    year.select_option("2024")
    page.wait_for_timeout(200)
    values = [
        lab(x).input_value() for x in ["Quantity", "Facility", "Note or reference"]
    ]
    check(
        values == ["500", "Pune", "Invoice 34"] and "355 kg" in txt(".zg-result"),
        "Change financial year with data entered",
        str(values) + " · " + txt(".zg-result"),
        True,
    )
    year.select_option("2025")
    lab("Activity type").select_option("custom")
    fields = {
        "Activity name": "Purchased steel",
        "Unit": "kg",
        "kg CO₂e per unit": "1.8",
        "Factor source and year": "Supplier example 2025",
        "Quantity": "100",
        "Facility": "Pune",
    }
    lab("Scope").select_option("3")
    for k, v in fields.items():
        lab(k).fill(v)
    check(
        "180 kg" in txt(".zg-result"), "Custom rate × quantity", txt(".zg-result"), True
    )
    click("Save activity")
    expect(button("Purchased steel")).to_be_visible()
    save(last, txt("tbody"))
    click("Purchased steel")
    click("Delete")
    click("Cancel")
    lab("Activity type").select_option("custom")
    actual = {k: lab(k).input_value() for k in fields}
    check(
        actual == fields and lab("Scope").input_value() == "3",
        "Edit recorded custom factor",
        str(actual) + " · Scope " + lab("Scope").input_value(),
        True,
    )
    for k, v in fields.items():
        lab(k).fill(v)
    lab("Scope").select_option("3")
    lab("kg CO₂e per unit").fill("1.9")
    click("Save changes")
    expect(css("tbody")).to_contain_text("0.19")
    page.reload()
    expect(css("tbody")).to_contain_text("0.19")
    save("Save and reload", txt("tbody"), shot=True)
    jump(link("Import data"))
    file = download("Download CSV template", "csv")
    pick = css("input[type=file]")
    pick.set_input_files(str(file))
    click("Import 2 activities")
    expect(css("tbody tr")).to_have_count(3)
    save(last, txt("tbody"), shot=True)
    jump(link("Import data"))
    pick.set_input_files(str(file))
    expect(css("p[role=alert]")).to_contain_text("Duplicate")
    save("Repeat the same file", txt("p[role=alert]"), shot=True)
    jump(link("Settings"))
    backup = download("Download backup", "json")
    lab("Restore a ZeroGraph backup").set_input_files(str(backup))
    expect(css(".zg-switch")).to_contain_text("(restored)")
    save(
        "Restore backup as new inventory",
        txt(".zg-switch") + " · " + txt(".zg-figure"),
        shot=True,
    )
    jump(link("Activity log"))
    click("Purchased steel")
    click("Delete")
    click("Confirm deletion")
    expect(css("tbody tr")).to_have_count(2)
    save("Remove one test row from restored copy", txt("tbody"))
    jump(link("Settings"))
    click("Delete workspace")
    save(last, txt("[role=dialog]"))
    click("Confirm deletion")
    expect(css(".zg-switch")).not_to_contain_text("(restored)")
    save(last, txt(".zg-switch"), shot=True)


def reconcile(btn, file):
    export = download(btn, "csv", b"kg_co2e", file)
    rows = list(csv.DictReader(export.open(encoding="utf-8-sig")))
    total = sum(float(r["kg_co2e"]) for r in rows)
    check(
        len(rows) == 72 and abs(total - 1193920.82724) < 1e-6,
        "Sum kg_co2e in " + file,
        f"{len(rows)} rows · {total:,.5f} kg CO₂e",
    )


def demo():
    visit("/demo")
    check(
        "1,193.9" in txt(".zg-figure"),
        "Open fictional dashboard",
        txt(".zg-figure"),
        True,
    )
    about = button("About total emissions")
    about.hover()
    expect(css("[role=tooltip]").first).to_be_attached()
    save("About total emissions", txt("[role=tooltip]"), shot=True)
    click(about)
    for n in range(1, 4):
        b = button("Scope " + str(n))
        for expected in ["false", "true"]:
            click(b)
            check(
                b.get_attribute("aria-pressed") == expected,
                last,
                "Active = " + str(b.get_attribute("aria-pressed")),
            )
    for v, n in [("q", 4), ("m", 12)]:
        lab("Chart interval").select_option(v)
        check(
            css(".zg-col").count() == n,
            "Interval " + v,
            str(css(".zg-col").count()) + " columns",
        )
        for col in css(".zg-col").all():
            click(col)
            check("tonnes" in last, "Select " + last.split(" ")[0], last)
    for mode, n in [("Scope", 3), ("Source", 5)]:
        lab("Breakdown by").select_option(mode)
        expect(css(".zg-source-list button")).to_have_count(n)
        for b in css(".zg-source-list button").all():
            click(b)
            val = float(txt(".zg-ring strong").replace(",", ""))
            check(abs(val - float(last.split()[-2])) < 0.051, last, txt(".zg-ring"))
    click("Export report")
    download("Download PDF", "pdf", b"%PDF-", "Dashboard.pdf")
    reconcile("Download activity CSV", "Dashboard.csv")
    click("Close")
    click("Add activity")
    expect(lab("Quantity")).to_be_visible()
    save(last, txt(".zg-result"), shot=True)
    click("Close")
    jump(link("View all"))
    for n in [50, 72]:
        click("Show more")
        check(
            css("tbody tr").count() == n, last, str(css("tbody tr").count()) + " rows"
        )
    for i, b in enumerate(css(".zg-log tbody button").all()):
        click(b)
        dialog = page.get_by_role("dialog")
        expect(dialog).to_be_visible()
        check(
            bool(lab("Quantity").input_value()),
            f"Activity {i+1} · " + last,
            txt(".zg-result"),
            i == 2,
        )
        click("Close")
    for scope, n in [("1", 24), ("2", 12), ("3", 36), ("", 72)]:
        lab("Filter scope").select_option(scope)
        while button("Show more").count():
            click("Show more")
        expect(css("tbody tr")).to_have_count(n)
        check(
            css("tbody tr").count() == n,
            "Filter scope " + (scope or "all"),
            str(css("tbody tr").count()) + " rows",
        )
    for value, n in [("Diesel (mineral)", 12), ("nonexistent", 0), ("", 72)]:
        lab("Search activities").fill(value)
        while button("Show more").count():
            click("Show more")
        check(
            css("tbody tr").count() == n,
            "Search " + (value or "clear"),
            str(css("tbody tr").count()) + " rows",
            n == 0,
        )
    jump(link("Reduction plan"))
    for i, el in enumerate(page.get_by_role("slider").all()):
        el.fill("50")
        save(
            f"Source {i+1} · 50%",
            txt(".zg-columns").split("Projected emissions")[-1][:108],
        )
    check(
        "Down 50.0%" in txt(".zg-columns"),
        "Reduce all by half",
        txt(".zg-columns").split("Projected emissions")[-1][:110],
        True,
    )
    click("Reset scenario")
    check(
        "Down 0.0%" in txt(".zg-columns"),
        last,
        txt(".zg-columns").split("Projected emissions")[-1][:105],
    )
    jump(link("Settings"))
    click("Reset demo data")
    click(button("Reset demo data", page.get_by_role("dialog")))
    save("Confirm reset of fictional data", txt(".zg-switch"))
    click(css(".zg-person"))
    save(last, txt("body")[-200:], shot=True)


def reports():
    visit("/demo/reports")
    expect(page.get_by_text("72 / 72", exact=True)).to_be_visible()
    save("Open report overview", txt(".rp-stats"), shot=True)
    download("Download detailed draft", "pdf", b"%PDF-", "Detailed-draft.pdf")
    download("Download PDF", "pdf", b"%PDF-", "Report.pdf")
    reconcile("Download activity CSV", "Report.csv")
    click("Set reporting boundary")
    rows = css(".rp-item").filter(has=button("Monthly"))
    expect(rows).to_have_count(6)
    for i, row in enumerate(rows.all()):
        click(button("Monthly", row))
        title = row.locator("b").first.inner_text()
        check(
            row.locator("[aria-pressed=true]").count() == 12,
            "Monthly · " + title,
            str(row.locator("[aria-pressed=true]").count()) + " months",
        )
        for b in row.locator(".rp-months button").all():
            click(b)
            check(
                b.get_attribute("aria-pressed") == "false",
                title + " · " + last,
                "Included = " + str(b.get_attribute("aria-pressed")),
            )
        click(button("Use recorded months", row))
        check(
            row.locator("[aria-pressed=true]").count() == 12,
            "Restore " + title,
            str(row.locator("[aria-pressed=true]").count()) + " months",
            i == 0,
        )
    lab("Facility").fill("Plant B")
    lab("Expected activity label").fill("Site generator")
    lab("Scope").select_option("1")
    click("Add expected source")
    check(rows.count() == 7, last, rows.last.inner_text()[:160], True)
    click("Remove")
    check(
        rows.count() == 6, "Remove expected test source", str(rows.count()) + " sources"
    )
    lab("Industry").fill("Test services")
    click("Apply to this draft")
    expect(button("Set reporting boundary")).to_be_visible()
    click("Setup")
    check(
        lab("Industry").input_value() == "Test services",
        "Return to Setup",
        lab("Industry").input_value(),
    )
    click("Evidence")
    sel = css(".rp select")
    for idx in range(72):
        sel.select_option(index=idx)
        label = sel.locator("option:checked").inner_text()
        check(
            label.startswith(str(idx + 1) + "."),
            "Evidence " + str(idx + 1),
            label,
            idx == 3,
        )
    lab("Search evidence").fill("electricity")
    check(
        sel.locator("option").count() == 12,
        "Filter electricity",
        str(sel.locator("option").count()) + " matches",
    )
    lab("Search evidence").clear()
    click(page.get_by_role("checkbox", name="Missing evidence only"))
    check(
        sel.locator("option").count() == 0,
        "Missing evidence only",
        txt(".rp")[-200:],
        True,
    )
    click(page.get_by_role("checkbox", name="Missing evidence only"))
    for tab in ["Approval", "Partners"]:
        click(tab)
        check("cannot be issued" in txt(".rp"), tab, txt(".rp")[-248:], True)
    click("Disclosures")
    save(last, txt(".rp tbody tr"), shot=True)
    download("Download disclosure CSV", "csv", b"BRSR", "Disclosures.csv")
    result = json.loads(
        download(
            "Export inventory JSON", "json", b"zerograph.inventory.v1", "Inventory.json"
        ).read_text()
    )
    rows = result["pack"]["rows"]
    total = sum(row["kg"] for row in rows)
    check(
        len(rows) == 72
        and abs(total - 1193920.82724) < 1e-5
        and result["status"] == "sample",
        "Reconcile inventory JSON",
        f"{len(rows)} sample rows · {total:,.5f} kg CO₂e",
    )
    click("Overview")
    check(button("Set reporting boundary").is_visible(), last, txt(".rp-stats"))


def empty():
    visit("/reports")
    click(css(".rp summary"))
    check(css(".rp details[open]").count() == 1, last, txt(".rp-list")[:220], True)
    click(css(".rp summary"))
    click("Disclosures")
    first = txt(".rp tbody tr") if css(".rp tbody tr").count() else txt(".rp")
    check(
        not css(".rp tbody tr").count()
        or css(".rp tbody tr td").nth(2).inner_text() not in ["0", "0.0"],
        "Empty inventory is not measured zero",
        first,
        True,
    )
    if button("Download disclosure CSV").is_enabled():
        data = download(
            "Download disclosure CSV", "csv", b"BRSR", "Blank-disclosures.csv"
        )
        records = list(csv.DictReader(data.open(encoding="utf-8-sig")))
        check(
            all(r["Value"] != "0" for r in records),
            "Empty disclosure CSV",
            str(records[0]),
        )
    if button("Export inventory JSON").is_enabled():
        result = json.loads(
            download(
                "Export inventory JSON",
                "json",
                b"zerograph.inventory.v1",
                "Blank-inventory.json",
            ).read_text()
        )
        check(
            not any(str(r[2]) == "0" for r in result["disclosures"]),
            "Empty JSON disclosures",
            str(result["disclosures"][:2]),
        )


def provider():
    for path in ["/login", "/signup"]:
        visit(path)
        click("Continue with Google")
        for _ in range(35):
            page.wait_for_timeout(300)
            if "accounts.google.com" in page.url or "chrome-error" in page.url:
                break
        host = urlsplit(page.url).hostname
        check(
            host == "accounts.google.com",
            path + " · Google handoff",
            host + " · " + page.title()[:70],
            True,
        )


def links():
    for section in ["Product", "Solutions", "Resources"]:
        visit("/")
        click(section)
        entries = css(".lp-drop > div a").all_text_contents()
        for i, entry in enumerate(entries):
            if i:
                visit("/")
                click(section)
            jump(css(".lp-drop > div a").nth(i))
    for path in ["/terms", "/privacy"]:
        visit(path)
        for anchor in css('a[href^="#"]').all():
            click(anchor)
            fragment = anchor.get_attribute("href")
            page.wait_for_timeout(820)
            position = css(fragment).first.evaluate(
                "e=>Math.round(e.getBoundingClientRect().top)"
            )
            check(
                -30 <= position < 900,
                last,
                fragment + " · top " + str(position) + " px",
            )
        for el in (
            ["Privacy Policy", "Contact Us"]
            if path == "/terms"
            else ["Contact ZeroGraph →"]
        ):
            visit(path)
            jump(link(el))
    visit("/demo/factors")
    expect(link("Use")).to_have_count(19)
    for i in range(19):
        el = link("Use").nth(i)
        value = el.get_attribute("href").split("factor=")[1]
        jump(el)
        check(
            lab("Activity type").input_value() == value,
            "Use " + value,
            txt(".zg-result"),
            i == 1,
        )
        page.go_back(wait_until="domcontentloaded")
    visit("/")
    for detail in css("summary").all():
        click(detail)
        check(css("details[open]").count() == 1, last, txt("details[open] p"))
        click(detail)
        check(
            not css("details[open]").count(),
            "Close FAQ",
            str(css("details[open]").count()) + " open",
        )


def explore(paths):
    seen = set()
    for path in paths:
        visit(path)
        anchors = css("a:visible")
        items = anchors.evaluate_all(
            """els=>els.map((a,i)=>[i,a.getAttribute('href'),(a.getAttribute('aria-label')||a.innerText).trim()])"""
        )
        for i, href, label in items:
            if (
                not href
                or href.startswith(("http", "#", "tel:"))
                or (href, label) in seen
                or "lovable" in label.lower()
            ):
                continue
            seen.add((href, label))
            if page.url != base + path:
                visit(path)
            el = anchors.nth(i)
            if not el.count() or el.get_attribute("href") != href:
                el = css(f'a[href="{href}"]:visible').first
            if href.startswith("mailto:"):
                click(el)
                check(
                    urlsplit(page.evaluate("window.mailDrafts.at(-1)")).path
                    == "zerograph.in@gmail.com",
                    label,
                    "Draft intercepted · " + href,
                )
            else:
                jump(el)


def public():
    explore(
        [
            "/",
            "/pricing",
            "/methodology",
            "/security",
            "/contact",
            "/blog",
            "/blog/understanding-scope-emissions",
            "/blog/getting-started-carbon-accounting",
            "/blog/csrd-compliance-guide",
            "/blog/carbon-offsets-guide",
            "/quiz",
            "/certifications",
            "/tools/industry",
            "/billing",
        ]
    )


def routes():
    explore(
        [
            "/login",
            "/signup",
            "/forgot-password",
            "/reset-password",
            "/verify",
            "/exchange",
            "/dashboard",
            "/activity",
            "/reports",
            "/calculator",
            "/data-import",
            "/help",
            "/settings",
            "/demo",
            "/demo/help",
            "/demo/reports",
            "/demo/settings",
            "/demo/calculator",
        ]
    )


def mobile():
    page.set_viewport_size({"width": 390, "height": 844})
    visit("/demo")
    click("Demo data")
    dlg = page.get_by_role("dialog")
    save(last, dlg.inner_text()[:160], shot=True)
    click("Close")
    for name in [
        "Activity log",
        "Calculator",
        "Reports",
        "Reduction plan",
        "Import data",
        "Emission factors",
        "Settings",
        "Help & support",
        "Overview",
    ]:
        click("Open navigation")
        jump(link(name, dlg))
        expect(dlg).to_have_count(0)
        w = page.evaluate("document.body.scrollWidth")
        check(w <= 390, "Mobile " + name, txt("h1") + " · " + str(w) + " px", True)
        if name == "Help & support":
            click("Create a workspace")
            save(last, dlg.inner_text()[:153], shot=True)
            click("Close")
        if name == "Settings":
            for opt in ["Switch workspace", "Create browser workspace"]:
                click(opt)
                save(opt, dlg.inner_text()[:144], shot=True)
                click("Close")
    click("Open navigation")
    click(dlg.locator(".zg-person"))
    expect(dlg).to_contain_text("Your account")
    save("Guest account", dlg.inner_text()[:200], shot=True)
    click("Close")
    click("Open navigation")
    click(dlg.locator(".zg-switch"))
    click(button("Create workspace", dlg))
    dlg.get_by_label("Organization name").fill("Customer test")
    click(button("Create workspace", dlg))
    expect(css(".zg-context")).to_have_text("Customer test")
    check(
        txt(".zg-figure") == "—",
        "Create browser workspace",
        txt(".zg-context") + " · " + txt(".zg-figure"),
        True,
    )
    lab("Financial year").select_option("2025")
    click("Add activity")
    dlg.get_by_label("Quantity").fill("1000")
    dlg.get_by_label("Facility").fill("Delhi")
    save("Enter mobile estimate", txt(".zg-result"), shot=True)
    click(button("Add activity", dlg))
    expect(css(".zg-figure")).to_contain_text("0.675")
    save("Save from mobile", txt(".zg-figure"), shot=True)
    click("Customer test")
    click(dlg.locator(".zg-option").filter(has_text="Demo workspace"))
    expect(css(".zg-figure")).to_contain_text("1,193.9")
    save("Switch to demo", txt(".zg-figure"), shot=True)
    jump(link("Return to my inventory"))
    expect(css(".zg-figure")).to_contain_text("0.675")
    save("Return from demo", txt(".zg-figure"), shot=True)


def inputs():
    visit("/calculator")
    lab("Financial year").select_option("2025")
    for value in ["", "0", "-20"]:
        lab("Quantity").fill(value)
        click("Save activity")
        msg = (
            css("form input:invalid").first.evaluate("e=>e.validationMessage")
            if css("form input:invalid").count()
            else txt("form [role=alert]")
        )
        check(
            bool(msg) and page.url.endswith("/calculator"),
            "Quantity " + (value or "blank"),
            msg,
            True,
        )
    lab("Quantity").fill("100")
    for o in lab("Activity type").locator("option").all():
        key = o.get_attribute("value")
        lab("Activity type").select_option(key)
        if key == "custom":
            continue
        check(
            "—" not in txt(".zg-result"),
            key + " × 100",
            txt(".zg-result"),
            key == "grid",
        )
    for field, value in [
        ("Activity name", "Zero-rate material"),
        ("Unit", "kg"),
        ("kg CO₂e per unit", "0"),
        ("Factor source and year", "Test declaration 2025"),
        ("Facility", "Test site"),
    ]:
        lab(field).fill(value)
    click("Save activity")
    expect(button("Zero-rate material")).to_be_visible()
    save("Enter documented zero rate", txt("tbody"), shot=True)
    jump(link("Reports"))
    download("Download detailed draft", "pdf", b"%PDF-", "Entered-zero.pdf")
    click("Disclosures")
    values = css(".rp tbody tr td:nth-child(3)").all_inner_texts()
    check(
        values[0] == "0" and values[1] == "—" and values[3] == "—",
        "Recorded zero and missing scope",
        txt(".rp tbody")[:226],
        True,
    )
    jump(link("Import data"))
    file = download("Download CSV template", "csv")
    rows = file.read_text(encoding="utf-8-sig").splitlines()
    pick = css("input[type=file]")
    for label, line in [
        ("Invalid unit", rows[1].replace("kWh", "litres")),
        ("Single row", rows[1]),
    ]:
        pick.set_input_files(
            dict(
                name="one.csv",
                mimeType="text/csv",
                buffer=("\n".join([rows[0], line]) + "\n").encode(),
            )
        )
        if label == "Invalid unit":
            expect(css("p[role=alert]")).to_be_visible()
            save(label, txt("p[role=alert]"), shot=True)
        else:
            btn = page.get_by_role("button", name=re.compile("^Import 1 activit"))
            expect(btn).to_be_visible()
            check(
                btn.inner_text() == "Import 1 activity",
                "Single-row button",
                btn.inner_text(),
                True,
            )
            click(btn)
            expect(css("tbody tr")).to_have_count(2)
            save(last, txt("tbody"), shot=True)


def tabs():
    visit("/dashboard")
    other = page.context.new_page()
    other.goto(base + "/calculator")
    other.get_by_role("combobox", name="Financial year").select_option("2025")
    other.get_by_label("Quantity").fill("1500")
    other.get_by_label("Facility", exact=True).fill("Mumbai")
    click(other.get_by_role("button", name="Save activity"))
    expect(other.locator("tbody")).to_contain_text("1.0125")
    expect(page.get_by_role("alert")).to_contain_text(
        "inventory changed in another tab"
    )
    save("Save 1,500 kWh in a second tab", txt("[role=alert]"), shot=True)
    other.close()
    click("Reload")
    expect(css(".zg-figure")).to_contain_text("1.0125")
    save(last, txt(".zg-figure"), shot=True)
    jump(link("Settings"))
    lab("Restore a ZeroGraph backup").set_input_files(
        dict(name="incomplete.json", mimeType="application/json", buffer=b"{}")
    )
    page.wait_for_timeout(350)
    feedback = css("[role=alert]:visible, [data-title]:visible")
    expect(feedback.first).to_be_visible()
    save("Import a damaged backup", feedback.first.inner_text(), shot=True)
    jump(link("Overview"))
    check("1.0125" in txt(".zg-figure"), "Original unchanged", txt(".zg-figure"))


def launch():
    from io import BytesIO
    import openpyxl, fitz

    visit("/pilots")
    jump(link("Request a pilot"))
    check(
        lab("I'm interested in").input_value() == "Reporting pilot",
        "Pilot enquiry preset",
        txt("form"),
        True,
    )
    visit("/owner")
    expect(page.get_by_text("Private dashboard", exact=True)).to_be_visible()
    save("Open owner dashboard while signed out", txt("main"), shot=True)
    visit("/dashboard")
    jump(page.get_by_role("link", name=re.compile("01 · Read a bill")))
    year = lab("Financial year")
    year.select_option("2025")
    book = openpyxl.Workbook()
    book.active.append(["date", "activity", "quantity", "unit", "facility", "note"])
    book.active.append(["2025-04-01", "grid", 1000, "litres", "Kochi", "Test import"])
    out = BytesIO()
    book.save(out)
    css("input[type=file]").first.set_input_files(
        dict(
            name="activity.xlsx",
            mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            buffer=out.getvalue(),
        )
    )
    expect(css("p[role=alert]").first).to_contain_text("kWh", timeout=20000)
    save("Upload workbook with electricity in litres", txt("p[role=alert]"), shot=True)
    page.get_by_label("Row 2 unit", exact=True).fill("kWh")
    click("Check edited rows")
    click("Import 1 activity")
    page.wait_for_url("**/activity")
    expect(page.get_by_role("heading", name="Activity log", exact=True)).to_be_visible()
    expect(css("tbody")).to_contain_text("Kochi")
    save("Correct the unit and save the workbook", txt("tbody"), shot=True)
    with fitz.open() as doc:
        pdf = doc.new_page(width=500, height=210)
        pdf.insert_text((44, 58), "Sample electricity bill", fontsize=20)
        pdf.insert_text((44, 108), "Electricity used   1,250 kWh", fontsize=22)
        pdf.insert_text((44, 160), "Amount due   INR 10,800", fontsize=14)
        files = [
            ("pdf", "application/pdf", doc.tobytes()),
            ("png", "image/png", pdf.get_pixmap(matrix=fitz.Matrix(3, 3)).tobytes()),
        ]
    for i, (ext, mime, blob) in enumerate(files):
        jump(link("Import data"))
        year.select_option("2025")
        click("Read a bill")
        css("input[type=file]").last.set_input_files(
            dict(name="Sample." + ext, mimeType=mime, buffer=blob)
        )
        use = button("Use 1250 kWh · grid")
        expect(use).to_be_visible(timeout=60000)
        save(
            "Extract 1,250 kWh from " + ext,
            txt(".launch-info:has(button:text('Use 1250'))"),
            shot=True,
        )
        click(use)
        expect(button("Import 1 activity")).to_have_count(0)
        page.get_by_label("Row 2 date", exact=True).fill("2025-0" + str(i + 5) + "-04")
        page.get_by_label("Row 2 facility", exact=True).fill("Chennai")
        click("Check edited rows")
        click("Import 1 activity")
        page.wait_for_url("**/activity")
        expect(
            page.get_by_role("heading", name="Activity log", exact=True)
        ).to_be_visible()
        expect(css("tbody")).to_contain_text("Chennai")
        expect(css("tbody tr")).to_have_count(i + 2)
        click(button("Grid electricity").first)
        expect(lab("Note or reference")).to_have_value("Sample." + ext)
        save(
            "Check date and facility, reopen " + ext,
            lab("Note or reference").input_value() + " · " + txt("tbody"),
            shot=True,
        )
        page.keyboard.press("Escape")
    jump(link("Overview"))
    expect(css(".zg-figure").first).to_contain_text("2.3625")
    measure = page.get_by_role("combobox", name="Measure")
    measure.select_option("monthly")
    results = css("section:has(> .launch-line:has-text('Facility comparison'))")
    check(
        "Chennai" in results.inner_text() and "Kochi" in results.inner_text(),
        "Compare two facilities per recorded month",
        results.inner_text(),
        True,
    )
    jump(link("Settings"))
    download("Download monthly calendar reminder", "ics", b"FREQ=MONTHLY")


def translations():
    import fitz

    visit("/demo/reports")
    for code in ["hi", "bn", "ta"]:
        page.get_by_role("combobox", name="Summary language").select_option(code)
        path = download("Download translated draft", "pdf", b"%PDF-")
        with fitz.open(path) as doc:
            assert len(doc) == 1 and doc[0].get_images()
            pix = doc[0].get_pixmap()
            pix.save(folder / ("draft-" + code + ".png"))
            save(
                "Render " + code + " summary",
                str(pix.width)
                + " × "
                + str(pix.height)
                + " · "
                + doc.metadata["title"],
                shot=True,
            )


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    for suite in names:
        count = 0
        last = "Open"
        (folder / (suite + ".clicks")).write_text("")
        (folder / (suite + ".jsonl")).write_text("")
        context = browser.new_context(
            service_workers="block",
            viewport={"width": 1440, "height": 900},
            permissions=["clipboard-read", "clipboard-write"],
            accept_downloads=True,
        )
        page = context.new_page()
        page.add_init_script(
            """Object.defineProperty(navigator,"doNotTrack",{value:"1"});window.mailDrafts=[];navigation.addEventListener("navigate",e=>{if(e.destination.url.startsWith("mailto:")){e.preventDefault();window.mailDrafts.push(e.destination.url)}})"""
        )
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(15000)
        errors = []
        try:
            globals()[suite]()
            check(not errors, "Browser runtime errors", errors or "None")
        except Exception as e:
            traceback.print_exc()
            try:
                save(last, str(e)[:480], False, True)
            except Exception:
                failures.append(str(e))
        finally:
            page.context.close()
    browser.close()
sys.exit(1 if failures else 0)
