import { z } from "zod";
import { activityFeed } from "./activityFeed.ts";
import { yearOf } from "./model.ts";

const intervalMs = 15 * 60 * 1000;
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
const meterBatch = z.strictObject({
  organizationId: z.uuid(),
  readings: z.array(z.strictObject({
    meterId: z.string().trim().regex(/^[\w.-]{1,32}$/),
    facility: z.string().trim().min(1).max(80),
    startUtc: z.iso.datetime({ precision: 0 }),
    kWh: z.number().positive().max(1e12),
  })).min(1).max(100),
});

export function meterActivityBatch(input: unknown, now = Date.now()) {
  const parsed = meterBatch.safeParse(input);
  if (!parsed.success) throw Error("Supply an organization and 1 to 100 positive 15-minute meter readings.");
  const records = parsed.data.readings.map(({ startUtc, meterId, facility, kWh }) => {
    const start = Date.parse(startUtc);
    if (!Number.isFinite(start) || start % intervalMs || new Date(start).toISOString() !== startUtc.replace(/Z$/, ".000Z"))
      throw Error("Use an exact UTC timestamp aligned to a 15-minute interval.");
    if (start + intervalMs > now) throw Error("Meter intervals must be complete before import.");
    return { reference: meterId + ":" + startUtc, facility, start: localDate.format(start), quantity: kWh, unit: "kWh" };
  });
  const year = yearOf(records[0].start);
  if (records.some((row) => yearOf(row.start) !== year))
    throw Error("Submit separate batches for different financial years.");
  return activityFeed.parse({
    organizationId: parsed.data.organizationId,
    feed: "meter-interval-15m",
    factor: "grid",
    year,
    records,
  });
}
