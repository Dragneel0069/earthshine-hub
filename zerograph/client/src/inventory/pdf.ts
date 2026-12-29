import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { format, scopeNames, precise, type Summary } from "./model";

import regular from "../assets/fonts/Inter-400.ttf?inline";
import semibold from "../assets/fonts/Inter-650.ttf?inline";

const green = "#05634B";
const dark = "#163831";
const muted = "#526863";
// Inter Latin is embedded for consistent rendering. Keep the detailed CSV lossless for all scripts.
const pdfText = (text: string) =>
  text.replace(/₂/g, "2").replace(/[^\x20-\x7e\u00a0-\u00ff–—]/g, "?");
export function inventoryPdf(s: Summary, name: string, demo: boolean) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.addFileToVFS("Inter.ttf", regular.split(",")[1]);
  doc.addFileToVFS("Inter-SemiBold.ttf", semibold.split(",")[1]);
  doc.addFont("Inter.ttf", "Inter", "normal");
  doc.addFont("Inter-SemiBold.ttf", "Inter", "bold");
  doc.setFont("Inter", "normal");
  const period = "1 Apr " + s.year + " - 31 Mar " + (s.year + 1);
  const stamp = demo ? "DEMO DATA" : "WORKING ESTIMATE";
  const text = (
    str: string,
    x: number,
    y: number,
    size = 10,
    color = dark,
    bold = false,
  ) => {
    doc
      .setFont("Inter", bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(color)
      .text(pdfText(str), x, y);
  };
  const width = 174;
  doc.setProperties({
    title: "ZeroGraph | " + stamp + " | FY " + s.year,
    author: "ZeroGraph",
  });
  doc.setFillColor(dark).rect(0, 0, 210, 65, "F");
  text("ZeroGraph", 18, 15, 15, "#AFF4CB", true);
  text(stamp, 147, 15, 10, "#AFF4CB", true);
  text("Carbon footprint report", 18, 34, 26, "#FFFFFF", true);
  const lines = doc.setFontSize(11).splitTextToSize(pdfText(name), width);
  lines
    .slice(0, 2)
    .forEach((l: string, i: number) => text(l, 18, 43 + i * 5, 11, "#FFFFFF"));
  text(period, 18, 58, 10, "#C5E6DD");
  text("GROSS EMISSIONS", 18, 82, 9, green, true);
  text(precise(s.total / 1000) + " tCO2e", 18, 96, 21, dark, true);
  text(
    s.rows.length +
      " activities across " +
      s.coverage +
      " of 12 months. Check facility and source gaps in Reports.",
    18,
    105,
    10,
    muted,
  );
  const tableStyle = {
    theme: "plain" as const,
    margin: { left: 18, right: 18, top: 32, bottom: 25 },
    styles: { font: "Inter", fontSize: 9, cellPadding: 2.6, textColor: dark },
    headStyles: { fillColor: green, textColor: "#FFFFFF" },
    alternateRowStyles: { fillColor: "#EFF7F3" },
  };
  autoTable(doc, {
    ...tableStyle,
    startY: 115,
    head: [["Scope", "Boundary", "tCO2e", "Share"]],
    body: s.byScope.map((kg, i) => [
      "Scope " + (i + 1),
      scopeNames[i],
      precise(kg / 1000),
      s.total ? format((kg / s.total) * 100) + "%" : "-",
    ]),
  });
  const draftCount = s.rows.filter(
    (r) => r.status === "draft" || r.status === "pending_review",
  ).length;
  let left = 18;
  if (s.total > 0) {
    s.byScope.forEach((kg, i) => {
      const segment = (width * kg) / s.total;
      doc
        .setFillColor(["#0CAC7B", "#508EF8", "#9871F4"][i])
        .rect(left, 160, segment, 3, "F");
      left += segment;
    });
  }
  text("Basis of preparation", 18, 178, 14, dark, true);
  const paragraphs = [
    "This estimate covers only the activities entered for the reporting period. It includes " +
      draftCount +
      " draft or pending records. Rejected records are excluded. Each entry is assigned to the start of its period.",
    "Activity quantity is multiplied by its recorded factor in kg CO2e per unit, then divided by 1,000 to report tonnes. Totals use unrounded records. No offsets have been deducted.",
    "Where used, CEA India v22 grid averages include renewables and cover location-based CO2 only. UK DESNZ 2025 factors are proxies outside the UK. Check data coverage, local relevance and any user-supplied factors before relying on the results.",
    "For internal review only. No assurance or certification of regulatory compliance is provided. Download the activity CSV for original text, record IDs and source references.",
  ];
  let y = 187;
  for (const p of paragraphs) {
    const lines = doc
      .setFont("Inter", "normal")
      .setFontSize(9.5)
      .splitTextToSize(p, width);
    doc.setTextColor(muted).text(lines, 18, y, { lineHeightFactor: 1.4 });
    y += lines.length * 4.8 + 4;
  }
  doc.addPage();
  text("Monthly breakdown", 18, 37, 16, dark, true);
  autoTable(doc, {
    ...tableStyle,
    startY: 44,
    head: [["Month", "Scope 1", "Scope 2", "Scope 3", "Total (tCO2e)"]],
    body: s.monthly.map((m, i) => [
      m.label + " " + (s.year + (i > 8 ? 1 : 0)),
      ...(m.count
        ? [...m.values, m.values.reduce((a, b) => a + b, 0)].map((kg) =>
            precise(kg / 1000),
          )
        : ["-", "-", "-", "No records"]),
    ]),
  });
  const sources = new Map<string, string[]>();
  for (const row of s.rows) {
    const f = row.factor;
    const values = [
      f.label,
      f.rate === null ? "Unavailable" : String(f.rate),
      f.unit,
      f.source,
    ];
    sources.set(JSON.stringify(values), values.map(pdfText));
  }
  text("Emission factors", 18, 174, 14, dark, true);
  autoTable(doc, {
    ...tableStyle,
    styles: { ...tableStyle.styles, fontSize: 8, cellPadding: 2.2 },
    startY: 180,
    head: [["Activity", "kg CO2e / unit", "Unit", "Reference"]],
    body: [...sources.values()],
    columnStyles: {
      0: { cellWidth: 48 },
      1: { cellWidth: 29 },
      2: { cellWidth: 28 },
    },
    rowPageBreak: "avoid",
  });
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    if (i > 1) {
      text(
        "ZeroGraph   /   FY " + s.year + "-" + (s.year + 1),
        18,
        18,
        11,
        green,
        true,
      );
      text(stamp, 147, 18, 10, green, true);
    }
    doc.setDrawColor("#D0DFD8").line(18, 275, 192, 275);
    text(
      "Generated " +
        new Date().toISOString().slice(0, 10) +
        " UTC      /      zerograph.in",
      18,
      283,
      9,
      muted,
    );
    text(i + " / " + pages, 176, 283, 9, muted);
  }
  return doc;
}
