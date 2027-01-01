import Papa from "papaparse";
import { factors, fy, isDate, makeItem, today, yearOf, type Item } from "./model.ts";

export const columnFields = [
  ["reference", "Bill or transaction reference"],
  ["line", "Stable line reference (optional)"],
  ["start", "Activity or billing start date"],
  ["end", "Billing end date (optional)"],
  ["quantity", "Physical consumption quantity"],
  ["unit", "Quantity unit (optional)"],
  ["facility", "Facility (optional if fixed below)"],
] as const;
type Field = (typeof columnFields)[number][0];
type Columns = Record<Field, string>;
export type ImportProfile = {
  feed: string;
  factor: string;
  facility: string;
  dateFormat: "iso" | "dmy";
  columns: Columns;
};
export type SourceTable = { header: string[]; rows: string[][] };

export const defaults: Record<"utility" | "accounting", ImportProfile> = {
  utility: {
    feed: "", factor: "grid", facility: "", dateFormat: "iso",
    columns: { reference: "bill reference", line: "", start: "period start", end: "period end",
      quantity: "consumption", unit: "unit", facility: "facility" },
  },
  accounting: {
    feed: "", factor: "", facility: "", dateFormat: "iso",
    columns: { reference: "bill number", line: "", start: "bill date", end: "",
      quantity: "quantity", unit: "unit", facility: "" },
  },
};

export function readSourceCsv(text: string): SourceTable {
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy", delimiter: "," });
  if (parsed.errors.length) throw Error("Invalid CSV. " + parsed.errors[0].message);
  const [heading, ...rows] = parsed.data;
  if (!heading || !rows.length || rows.length > 500 || heading.length > 80)
    throw Error("Use a header and 1 to 500 rows with up to 80 columns.");
  const header = heading.map((name) => name.trim().toLowerCase());
  if (header.some((name) => !name || name.length > 100) || new Set(header).size !== header.length)
    throw Error("Use distinct, named columns with headers up to 100 characters.");
  const ragged = rows.findIndex((row) => row.length !== header.length);
  if (ragged >= 0) throw Error("CSV row " + (ragged + 2) + " has a different column count from the header.");
  return { header, rows };
}

function activityDate(text: string, format: ImportProfile["dateFormat"]) {
  const date = format === "dmy" ? text.replace(/^(\d{2})([/-])(\d{2})\2(\d{4})$/, "$4-$3-$1") : text;
  if (!isDate(date) || (format === "dmy" && date === text)) throw Error("Date does not match the selected format.");
  return date;
}

async function sourceId(workspace: string, feed: string, reference: string, line: string) {
  if (!crypto.subtle) throw Error("Use HTTPS or localhost to prepare recurring imports.");
  const data = new TextEncoder().encode(JSON.stringify(["zerograph.import.v1", workspace, feed.toLowerCase(), reference, line]));
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", data)).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
}

export async function prepareSourceImport(
  table: SourceTable, profile: ImportProfile, workspace: string, year: number, existing: Item[],
) {
  const feed = profile.feed.trim();
  if (!feed || feed.length > 40 || /[\r\n]/.test(feed)) throw Error("Enter a feed name of 1 to 40 characters.");
  const factor = factors(year).find((candidate) => candidate.key === profile.factor);
  if (!factor || factor.rate == null) throw Error("Choose an available activity factor for this financial year.");
  const indexes = Object.fromEntries(columnFields.map(([field, label]) => {
    const name = profile.columns[field];
    const index = table.header.indexOf(name);
    if (index < 0 && (name || ["reference", "start", "quantity"].includes(field)))
      throw Error("Choose an input column for " + label.toLowerCase() + ".");
    return [field, index];
  })) as Record<Field, number>;

  const identifiers = new Set<string>();
  const drafts: Item[] = [];
  for (const [index, cells] of table.rows.entries()) {
    try {
      const cell = (field: Field) => cells[indexes[field]]?.trim() ?? "";
      const reference = cell("reference");
      const line = cell("line");
      if (!reference || reference.length > 65 || line.length > 30 || /[\r\n]/.test(reference + line))
        throw Error("Use a reference of 1 to 65 characters and a line reference up to 30.");
      if (indexes.line >= 0 && !line) throw Error("Enter the selected line reference.");
      const date = activityDate(cell("start"), profile.dateFormat);
      if (yearOf(date) !== year) throw Error("Date must fall in " + fy(year) + ".");
      const endText = cell("end");
      const end = endText ? activityDate(endText, profile.dateFormat) : date;
      if (end < date || end > today() || yearOf(end) !== year)
        throw Error("Use a completed period in the same financial year.");
      const quantity = cell("quantity");
      if (!/^(?:\d+\.?\d*|\.\d+)$/.test(quantity))
        throw Error("Use physical consumption with a decimal point and no grouping separators.");
      if (indexes.unit >= 0 && cell("unit").toLowerCase() !== factor.unit.toLowerCase())
        throw Error("Expected " + factor.unit + " for " + factor.label + ".");
      const facility = cell("facility") || profile.facility.trim();
      if (!facility || facility.length > 80) throw Error("Supply a facility of 1 to 80 characters.");
      const id = await sourceId(workspace, feed, reference, line);
      if (identifiers.has(id)) throw Error("Repeated reference. Map a stable line identifier for multi-line bills.");
      identifiers.add(id);
      const row = {
        ...makeItem(factor, Number(quantity), date, facility,
          feed + " · Ref " + reference + (line ? " · Line " + line : "")),
        end, id,
      };
      drafts.push(row);
    } catch (error) {
      throw Error("CSV row " + (index + 2) + " · " + (error instanceof Error ? error.message : "Invalid record."));
    }
  }
  return reconcileSourceImport(drafts, existing);
}


export class SourceConflict extends Error {}

export function reconcileSourceImport(drafts: Item[], existing: Item[]) {
  const previous = new Map(existing.map((row) => [row.id, row]));
  const pending = drafts.filter((row) => {
    const saved = previous.get(row.id);
    if (!saved) return true;
    if (saved.status === "rejected" || saved.date !== row.date ||
      (saved.end || saved.date) !== (row.end || row.date) || saved.site !== row.site ||
      saved.quantity !== row.quantity || saved.factor.key !== row.factor.key ||
      saved.factor.unit !== row.factor.unit) {
      throw new SourceConflict("This source reference already exists with different data or was rejected. Review the existing entry.");
    }
    return false;
  });
  return { drafts: pending, skipped: drafts.length - pending.length };
}
