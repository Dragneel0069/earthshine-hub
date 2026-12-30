import Papa from "papaparse";
import {
  factors,
  fy,
  makeItem,
  yearOf,
  type Item,
  type Summary,
} from "./model.ts";

export function download(filename: string, text: string) {
  const url = URL.createObjectURL(
    new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const template = (year: number) =>
  Papa.unparse([
    ["date", "activity", "quantity", "unit", "facility", "note"],
    [
      year + "-04-01",
      "grid",
      "1000",
      "kWh",
      "Office",
      "Sample electricity bill",
    ],
    [year + "-04-01", "diesel", "20", "L", "Plant", "Sample receipt"],
  ]);
const identity = (r: Item) =>
  JSON.stringify([
    r.date,
    r.factor.key,
    r.quantity,
    r.site.toLowerCase(),
    r.note.toLowerCase(),
  ]);
export function parseBatch(text: string, year: number, existing: Item[]) {
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    delimiter: ",",
  });
  if (parsed.errors.length)
    throw Error("Invalid CSV. " + parsed.errors[0].message);
  const [header, ...lines] = parsed.data;
  if (
    header?.length !== 6 ||
    header.map((s) => s.trim().toLowerCase()).join(",") !==
    "date,activity,quantity,unit,facility,note"
  )
    throw Error("Use the six columns from the CSV template in the same order.");
  if (!lines.length || lines.length > 500)
    throw Error("Use 1 to 500 activity rows per import.");
  const catalog = factors(year);
  const used = new Set(existing.map(identity));
  return lines.map((cells, i) => {
    try {
      if (cells.length !== 6) throw Error("Expected six columns.");
      const [date, key, value, unit, site, note] = cells.map((v) => v.trim());
      if (yearOf(date) !== year)
        throw Error("Date must fall in " + fy(year) + ".");
      const factor = catalog.find((f) => f.key === key);
      if (!factor)
        throw Error("Unknown activity code. See the factor library.");
      if (factor.unit !== unit)
        throw Error("Expected " + factor.unit + " for " + factor.label + ".");
      if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value))
        throw Error("Use a positive number without commas for quantity.");
      if (site.length > 80 || note.length > 160)
        throw Error("Limit facility to 80 characters and note to 160.");
      const row = makeItem(factor, Number(value), date, site, note);
      if (used.has(identity(row)))
        throw Error(
          "Duplicate activity. Add a unique bill or trip reference for separate records.",
        );
      used.add(identity(row));
      return row;
    } catch (err) {
      throw Error(
        "Row " +
          (i + 2) +
          " · " +
          (err instanceof Error ? err.message : "Invalid activity."),
      );
    }
  });
}
export function auditCsv(summary: Summary, name: string, demo: boolean) {
  return Papa.unparse(
    [
      [
        "inventory",
        "organization",
        "financial_year",
        "activity_id",
        "period_start",
        "period_end",
        "facility",
        "scope",
        "category",
        "activity",
        "quantity",
        "unit",
        "kg_co2e_per_unit",
        "source",
        "kg_co2e",
        "t_co2e",
        "status",
        "reference",
      ],
      ...summary.rows.map((r) => [
        demo ? "DEMO" : "Working estimate",
        name,
        fy(summary.year),
        r.id,
        r.date,
        r.end || r.date,
        r.site,
        r.factor.scope,
        r.factor.category,
        r.factor.label,
        r.quantity,
        r.factor.unit,
        r.factor.rate,
        r.factor.source,
        r.kg,
        Number((r.kg / 1000).toPrecision(15)),
        r.status,
        r.note,
      ]),
    ],
    { escapeFormulae: /^\s*[=+@\-\t\r\n]/ },
  );
}
