import { resourceDisclosures } from "./resources.ts";
import type { jsPDF } from "jspdf";
import type { autoTable } from "jspdf-autotable";
import type QR from "qrcode-generator";
import {
  assess,
  category,
  disclosures,
  fmt,
  isProxy,
  month,
  months,
  pct,
  sum,
  type Pack,
  type Version,
} from "./core.ts";
import { fy } from "./library.ts";

const ink = "#103E36",
  green = "#007760",
  mint = "#DCF6E8",
  pale = "#F2F8F5",
  muted = "#48675F",
  white = "#FFFFFF";
const safe = (s: string) =>
  s
    .replace(/₂/g, "2")
    .replace(/[–—]/g, "-")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?");
const date = (s: string) =>
  new Date(s).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export function render(
  d: jsPDF,
  table: typeof autoTable,
  qr: typeof QR,
  pack: Pack,
  meta?: Version,
  demo = false,
) {
  const { profile: p, rows, year } = pack;
  const a = assess(pack);
  const label = demo
    ? "ILLUSTRATIVE SAMPLE"
    : meta
      ? "ISSUED   /   V" + meta.version
      : "DRAFT   /   UNAPPROVED";
  const name = p.legal || pack.org,
    yearLabel = fy(year);
  d.setProperties({
    title: safe(name + " | Greenhouse gas inventory | " + yearLabel),
    author: "ZeroGraph",
    subject: label,
  });
  let y = 0;
  function box(x: number, top: number, w: number, h: number, c: string) {
    d.setFillColor(c);
    d.rect(x, top, w, h, "F");
  }
  function text(
    s: string,
    x: number,
    top: number,
    size = 10,
    c = ink,
    bold = false,
    align: "left" | "right" = "left",
  ) {
    d.setTextColor(c);
    d.setFont("helvetica", bold ? "bold" : "normal");
    d.setFontSize(size);
    d.text(safe(s), x, top, { align });
  }
  function room(h: number) {
    if (y + h > 272) {
      d.addPage();
      y = 31;
    }
  }
  function lines(
    s: string,
    width: number,
    size: number,
    bold = false,
  ): string[] {
    d.setFont("helvetica", bold ? "bold" : "normal");
    d.setFontSize(size);
    return d.splitTextToSize(safe(s), width);
  }
  function para(s: string, size = 10, c = muted, bold = false) {
    for (const l of lines(s, 176, size, bold)) {
      room(size * 0.48);
      text(l, 16, y, size, c, bold);
      y += size * 0.48;
    }
    y += 3;
  }
  function page(section: string, title: string, desc: string) {
    d.addPage();
    text(section.toUpperCase(), 16, 34, 9, green, true);
    text(title, 16, 46, 22, ink, true);
    y = 56;
    para(desc);
  }
  function sub(s: string) {
    room(29);
    y += 4;
    text(s, 16, y, 13, ink, true);
    y += 7;
  }
  function field(title: string, s: string) {
    room(17);
    text(title.toUpperCase(), 16, y, 8, green, true);
    y += 5;
    para(s.trim() || "Not supplied.");
  }
  function grid(
    head: string[],
    body: string[][],
    widths: number[] = [],
    size = 8.7,
  ) {
    room(25);
    table(d, {
      head: [head],
      body: (body.length ? body : [["No entries"]]).map((r) => r.map(safe)),
      startY: y,
      margin: { left: 16, right: 16, top: 27, bottom: 26 },
      theme: "plain",
      styles: {
        textColor: ink,
        fontSize: size,
        cellPadding: 2.2,
        overflow: "linebreak",
        valign: "middle",
      },
      headStyles: { fillColor: ink, textColor: white, fontStyle: "bold" },
      alternateRowStyles: { fillColor: pale },
      columnStyles: Object.fromEntries(
        widths.map((cellWidth, i) => [i, { cellWidth }]),
      ),
      rowPageBreak: "avoid",
    });
    y =
      (d as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 9;
  }
  const data = (v: number[], subset = rows) =>
    v.map((x, i) =>
      subset.some((r) => r.factor.scope === i + 1) ? fmt(x) : "-",
    );
  const figures = data(a.scopes);
  const amount = (n: number) => fmt(n) + " tCO2e";
  box(0, 0, 210, 135, ink);
  text("ZeroGraph", 16, 20, 19, white, true);
  text(label, 194, 19, 9, mint, true, "right");
  text(
    yearLabel + "    /    01 APR " + year + "  -  31 MAR " + (year + 1),
    16,
    44,
    10,
    mint,
    true,
  );
  text("Greenhouse gas", 16, 64, 32, white, true);
  text("inventory", 16, 78, 32, white, true);
  const title = lines(name, 135, 15, true);
  title
    .slice(0, 2)
    .forEach((s, i) =>
      text(
        s + (i === 1 && title.length > 2 ? "..." : ""),
        16,
        97 + i * 7,
        15,
        white,
        true,
      ),
    );
  if (meta) {
    const link = "https://zerograph.in/verify/" + meta.id;
    const q = qr(0, "M");
    q.addData(link);
    q.make();
    const n = q.getModuleCount(),
      step = 36 / (n + 8);
    box(158, 78, 36, 36, white);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        if (q.isDark(i, j))
          box(
            158 + (j + 4) * step,
            78 + (i + 4) * step,
            step + 0.02,
            step + 0.02,
            "#000000",
          );
    text("Check PDF online", 160, 120, 8, mint, true);
    d.link(158, 78, 36, 45, { url: link });
    text(meta.id, 16, 121, 9, mint);
  } else
    text(
      demo
        ? "Synthetic data for demonstration only"
        : "Working copy for internal review",
      16,
      120,
      10,
      mint,
    );
  text("GROSS EMISSIONS   /   ENTERED SOURCES", 16, 151, 9, green, true);
  text(amount(a.total), 16, 166, 21, ink, true);
  let x = 16;
  const colors = [ink, "#00A47E", "#85DABA"];
  a.scopes.forEach((v, i) => {
    const w = a.total ? (178 * v) / a.total : 0;
    if (w) box(x, 175, w, 4, colors[i]);
    x += w;
    box(16 + i * 60, 188, 3, 3, colors[i]);
    text("SCOPE " + (i + 1), 22 + i * 60, 191, 8, muted, true);
    text(figures[i], 16 + i * 60, 201, 13, ink, true);
    text(
      figures[i] === "-" ? "No records" : pct(v, a.total) + " of total",
      16 + i * 60,
      208,
      9,
      muted,
    );
  });
  box(16, 219, 178, 30, mint);
  text("SOURCE-MONTHS", 21, 229, 8, ink, true);
  text(a.covered + " / " + a.expected, 21, 241, 13, ink, true);
  text("DOCUMENTED ROWS", 80, 229, 8, ink, true);
  text(a.documents + " / " + rows.length, 80, 241, 13, ink, true);
  text("ESTIMATED ROWS", 145, 229, 8, ink, true);
  text(String(a.estimated), 145, 241, 13, ink, true);
  y = 260;
  para(
    meta
      ? "Management approved this version. Check file integrity and current status online. Independent assurance requires a separate statement."
      : "Incomplete or illustrative data may understate emissions. This copy carries no management approval or independent assurance.",
    9,
  );
  page(
    "01    /    Executive summary",
    "Scope and boundary",
    "Gross tonnes of carbon dioxide equivalent (tCO2e) before offsets or removals. Totals use location-based electricity and only include the sources entered.",
  );
  field(
    "Reporting entity",
    name + "  ·  " + (p.sector || "Sector not supplied"),
  );
  field("Consolidation approach", p.method);
  field("Organizational and operational boundaries", p.boundary);
  field("Exclusions and known gaps", p.exclusions);
  sub("Emissions by facility");
  grid(
    ["Facility", "Scope 1", "Scope 2", "Scope 3", "Total tCO2e"],
    a.sites.map(([site, v]) => [
      site,
      ...data(
        v,
        rows.filter((r) => (r.site.trim() || "Unassigned") === site),
      ),
      fmt(v.reduce((n, x) => n + x, 0)),
    ]),
    [60, 29, 29, 29, 31],
  );
  const top = [...a.sites].sort(
    (a, b) => b[1].reduce((n, x) => n + x) - a[1].reduce((n, x) => n + x),
  )[0];
  if (top && a.total)
    para(
      top[0] +
        " accounts for " +
        pct(
          top[1].reduce((n, x) => n + x),
          a.total,
        ) +
        " of recorded emissions. Review evidence coverage before prioritizing action.",
    );
  para(
    "A dash marks a scope with no records. Totals include entered activities only. Figures are rounded after aggregation.",
    9,
  );
  page(
    "02    /    Activity",
    "Monthly profile",
    "Activities are allocated to the month of their start date. Records marked rejected are excluded. A dash indicates a month without entries.",
  );
  grid(
    ["Month", "Rows", "Scope 1", "Scope 2", "Scope 3", "Total tCO2e"],
    months
      .map((m, i) => {
        const r = rows.filter((x) => month(x.date) === i);
        return [
          m + " " + (i < 9 ? year : year + 1),
          String(r.length),
          ...(r.length
            ? [
                ...data(
                  [1, 2, 3].map(
                    (s) => sum(r.filter((x) => x.factor.scope === s)) / 1000,
                  ),
                  r,
                ),
                fmt(sum(r) / 1000),
              ]
            : ["-", "-", "-", "-"]),
        ];
      })
      .concat([
        ["Full year", String(rows.length), ...data(a.scopes), fmt(a.total)],
      ]),
  );
  sub("Calculation basis");
  para(
    "Activity quantity x applicable kg CO2e per unit / 1,000 = tCO2e. The India electricity factor measures CO2 only. Bundled UK factors are geographic proxies. See the factor register for vintage, units and sources.",
  );
  field("Gas coverage and global warming potentials", p.gwp);
  field("Scope 2 contractual instruments and market method", p.marketNote);
  page(
    "03    /    Value chain",
    "Scope 3 screening",
    "All 15 GHG Protocol categories are shown. Amounts reflect selected activities. Review exclusions, allocations and possible double counting before external disclosure.",
  );
  grid(
    ["#", "Category", "Rows", "tCO2e", "Assessment or reason"],
    a.scope3.map((r, i) => [
      String(i + 1),
      r.label,
      String(r.count),
      r.count ? fmt(r.total) : "-",
      r.note || (r.count ? "Included" : "Unassessed"),
    ]),
    [10, 57, 16, 25, 70],
    8,
  );
  const unmapped = rows.filter((r) => r.factor.scope === 3 && !category(r));
  if (unmapped.length)
    para(
      unmapped.length +
        " unclassified rows contribute " +
        amount(sum(unmapped) / 1000) +
        " to Scope 3.",
    );
  page(
    "04    /    Data quality",
    "Completeness and evidence",
    "Coverage measures expected facility, source and month combinations with at least one record. It cannot detect sources omitted from the organization's schedule.",
  );
  grid(
    ["Measure", "Result", "Basis"],
    [
      [
        "Scheduled coverage",
        pct(a.covered, a.expected),
        a.covered + " of " + a.expected + " expected source-months",
      ],
      [
        "Primary evidence",
        pct(a.primary, rows.length),
        a.primary + " activities with primary documents",
      ],
      [
        "Document coverage",
        pct(a.documents, rows.length),
        a.documents + " activities with attached files",
      ],
      [
        "Estimates",
        pct(a.estimated, rows.length),
        a.estimated + " activities documented as estimates",
      ],
      [
        "Proxy factors",
        pct(a.proxy, a.total),
        amount(a.proxy) + " using flagged proxies",
      ],
    ],
    [53, 33, 92],
  );
  field("Uncertainty and controls", p.uncertainty);
  sub("Expected sources");
  grid(
    ["Facility / source", "Expected months", "Gaps"],
    a.checks.map((c) => [
      c.site + " / S" + c.scope + " · " + c.label,
      c.due.length === 12 ? "Monthly" : c.due.map((i) => months[i]).join(", "),
      c.missing.map((i) => months[i]).join(", ") || "None",
    ]),
    [68, 61, 49],
    8,
  );
  if (a.errors.length) {
    sub("Open checks");
    a.errors.forEach((e) => para("- " + e, 9));
  }
  page(
    "05    /    Performance",
    "Comparison and action",
    "Comparison uses the entered inventory in the selected earlier year. Check boundary, coverage and changes in methodology before interpreting movements.",
  );
  if (pack.baseline)
    grid(
      ["Scope", "FY " + p.base + " start", yearLabel, "Difference (tCO2e)"],
      a.scopes.map((v, i) => [
        "Scope " + (i + 1),
        fmt(pack.baseline![i]),
        figures[i],
        figures[i] === "-" ? "-" : fmt(v - pack.baseline![i]),
      ]),
    );
  else
    para("No comparison inventory supplied. Change has not been calculated.");
  field("Comparison basis and recalculation policy", p.baseNote);
  sub("Intensity of the recorded inventory");
  grid(
    ["Denominator", "Activity", "tCO2e per unit"],
    [
      ["Revenue (INR)", p.revenue],
      ["Headcount", p.staff],
      ["Production (" + (p.unit || "unit") + ")", p.production],
    ].map(([k, n]) => [
      k,
      +n > 0 ? fmt(+n) : "Unavailable",
      +n > 0 ? fmt(a.total / +n, 8) : "-",
    ]),
  );
  sub("Reduction planning");
  if (p.target)
    para(
      "A " +
        p.target +
        "% reduction from the current inventory would avoid " +
        amount((a.total * Number(p.target)) / 100) +
        " and leave " +
        amount(a.total * (1 - Number(p.target) / 100)) +
        ". This scenario does not measure achieved savings.",
    );
  field("Actions, owners and timelines", p.reduction);
  page(
    "06    /    Disclosures",
    "Reporting crosswalk",
    "Selected BRSR Principle 6 and GRI 305 indicators for preparation. E7 refers to essential indicator 7 and L2 to leadership indicator 2. Missing inputs are blank.",
  );
  grid(
    ["Reference", "Measure", "Value", "Unit"],
    disclosures(pack, a)
      .slice(0, 16)
      .map((r) => r.slice(0, 4)),
    [48, 64, 34, 32],
    7.7,
  );
  const resources = resourceDisclosures(p);
  if (resources.length) {
    page(
      "06    /    Disclosures",
      "Energy, water and waste",
      "Selected Principle 6 resource metrics. Blank values indicate missing inputs.",
    );
    grid(
      ["Reference", "Measure", "Value", "Unit", "Basis"],
      resources,
      [23, 44, 25, 30, 56],
      7.5,
    );
  }
  para(
    "Check turnover, PPP adjustment, physical output, gas coverage and boundary against the applicable filing year. This extract is incomplete for regulatory filing.",
    9,
  );
  sub("ISO 14064-1:2018 reporting controls");
  field("Inventory purpose", p.isoPurpose ?? "");
  field("Intended report users", p.isoUsers ?? "");
  field("Criteria for significant indirect emissions", p.isoSignificance ?? "");
  para(
    "GHG Protocol Corporate Standard concepts inform the scopes. ISO 14064-1 inventory topics are covered in sections 1-5 and the registers. ISO 14064-3 verification requires a separate engagement. No certification or compliance opinion is implied.",
    9,
  );
  page(
    "07    /    Methodology",
    "Emission factor register",
    "Each factor is shown in kg CO2e per activity unit unless the source specifies CO2 only. A proxy requires an assessment of local applicability.",
  );
  const ids = new Map(
    a.sources.map((f, i) => [JSON.stringify(f), "F" + (i + 1)]),
  );
  grid(
    ["ID", "Scope / source", "Rate", "Unit", "Publication / year / basis"],
    a.sources.map((f) => [
      ids.get(JSON.stringify(f))!,
      "S" + f.scope + " · " + f.label,
      String(f.rate),
      f.unit,
      f.source +
        (isProxy({ factor: f } as (typeof rows)[number]) ? " · proxy" : ""),
    ]),
    [14, 42, 30, 27, 65],
    8,
  );
  sub("Reference publications");
  para(
    "Central Electricity Authority, CO2 Baseline Database for the Indian Power Sector, version 22, Annexure I. The grid rate in t CO2/MWh equals kg CO2/kWh.",
    9,
  );
  d.textWithLink("CEA India  /  Source publication", 16, y, {
    url: "https://cea.nic.in/api/cdm-report-version/view-pdf/en/82",
  });
  y += 10;
  para(
    "UK Department for Energy Security and Net Zero, Greenhouse gas reporting conversion factors 2025. Other sources are provided by the reporting organization or its suppliers.",
    9,
  );
  d.textWithLink("DESNZ  /  Conversion factors", 16, y, {
    url: "https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025",
  });
  page(
    "08    /    Review trail",
    "Activity and evidence register",
    "The entry number follows the frozen row order. Document hashes are SHA-256. Original files require permission. Full activity IDs and Unicode text are available in the companion JSON export.",
  );
  grid(
    [
      "# / Date",
      "Facility / Factor",
      "Quantity",
      "kg CO2e",
      "Evidence and assumptions",
    ],
    rows.map((r, i) => {
      const ev = r.proof;
      return [
        String(i + 1) +
          "\n" +
          r.date +
          (r.end && r.end !== r.date ? "\n" + r.end : ""),
        r.site +
          "\n" +
          ids.get(JSON.stringify(r.factor)) +
          (category(r) ? " · Cat " + category(r) : ""),
        fmt(r.quantity, 6) + " " + r.factor.unit,
        fmt(r.kg, 6),
        [ev?.kind || "Missing", ev?.name, ev?.hash, ev?.note, r.note]
          .filter(Boolean)
          .join("\n"),
      ];
    }),
    [25, 32, 27, 25, 69],
    7.6,
  );
  page(
    "09    /    Authorization",
    "Management declaration",
    meta
      ? "The approver accepted responsibility for the reporting boundary, underlying data, assumptions and exclusions in this version."
      : "This document has not been approved. Management should review the boundary, completeness, evidence and measurement assumptions before issue.",
  );
  if (meta) {
    field("Report ID", meta.id + "  /  Version " + meta.version);
    field("Prepared by", meta.maker + "  /  " + date(meta.submitted));
    field("Approved by", meta.reviewer + "  /  " + date(meta.issued!));
    field("Frozen inventory digest (SHA-256)", meta.digest);
    sub("Check this document");
    para(
      "Scan the cover code or follow the link below and select this original PDF. The registry checks the exact file against a detached ZeroGraph signature. A copied QR code alone cannot authenticate the file.",
      9,
    );
    const link = "https://zerograph.in/verify/" + meta.id;
    d.textWithLink(link, 16, y, { url: link });
    y += 11;
  }
  sub("Independent assurance");
  para(
    "This inventory carries no embedded independent assurance opinion. Obtain any separate signed statement from the reporting organization and check the exact version, scope, criteria, level and limitations.",
  );
  sub("Use of this document");
  para(
    "Preserve the original file. Corrections require a new version. Share only with authorized recipients. Names or characters unsupported by the PDF typeface appear as question marks. Refer to the UTF-8 companion export for original text.",
    9,
  );
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    d.setPage(i);
    if (i > 1) {
      text("ZeroGraph", 16, 15, 13, ink, true);
      text(yearLabel + "    /    " + label, 194, 15, 8, green, true, "right");
      box(16, 20, 178, 0.4, mint);
    }
    box(16, 278, 178, 0.4, mint);
    text(
      meta ? "ZG   /   " + meta.id : label + "   /   ZeroGraph",
      16,
      286,
      8,
      muted,
    );
    text(i + "   /   " + n, 194, 286, 8, green, true, "right");
  }
  return d;
}
