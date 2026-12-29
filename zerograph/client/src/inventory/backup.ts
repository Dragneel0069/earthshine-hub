import { z } from "zod";
import { calculate, itemSchema, today, yearOf, type Item } from "./model.ts";

export function backupText(name: string, rows: Item[]) {
  return JSON.stringify({ version: 1, name, rows });
}
const schema = z.object({
  version: z.literal(1),
  name: z.string().trim().min(1).max(80),
  rows: z.array(itemSchema).max(20000),
});
export function restoreText(raw: string) {
  try {
    const { name, rows } = schema.parse(JSON.parse(raw));
    const ids = new Set<string>();
    const now = today();
    for (const row of rows) {
      if (
        ids.has(row.id) ||
        row.status !== "draft" ||
        row.date > now ||
        yearOf(row.date) < 2019 ||
        calculate(row.quantity, row.factor.rate) !== row.kg ||
        !row.factor.source.trim()
      ) {
        throw Error();
      }
      ids.add(row.id);
    }
    return { name, rows };
  } catch {
    throw Error(
      "Invalid ZeroGraph backup. Check dates, duplicate IDs and calculations. No records were changed.",
    );
  }
}
