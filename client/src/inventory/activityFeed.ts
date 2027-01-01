import { z } from "zod";
import { years } from "./model.ts";
import { prepareSourceImport } from "./recurringImport.ts";

const key = (limit: number) => z.string().trim().min(1).max(limit);
export const activityFeed = z.strictObject({
  organizationId: z.uuid().toLowerCase(),
  feed: key(40),
  factor: key(80),
  year: z.number().int(),
  records: z.array(z.strictObject({
    reference: key(65),
    line: key(30).optional(),
    start: key(10),
    end: key(10).optional(),
    quantity: z.union([key(32), z.number().positive()]),
    unit: key(40),
    facility: key(80),
  })).min(1).max(100),
});

export function prepareActivityFeed(batch: z.infer<typeof activityFeed>) {
  if (!years().includes(batch.year)) throw Error("Choose an available Indian financial year.");
  const header = ["reference", "line", "start", "end", "quantity", "unit", "facility"];
  const rows = batch.records.map((row) =>
    [row.reference, row.line ?? "", row.start, row.end ?? "", String(row.quantity), row.unit, row.facility]);
  return prepareSourceImport({ header, rows }, {
    feed: batch.feed,
    factor: batch.factor,
    facility: "",
    dateFormat: "iso",
    columns: {
      reference: "reference", line: batch.records.some((row) => row.line) ? "line" : "",
      start: "start", end: "end", quantity: "quantity", unit: "unit", facility: "facility",
    },
  }, batch.organizationId, batch.year, []);
}
