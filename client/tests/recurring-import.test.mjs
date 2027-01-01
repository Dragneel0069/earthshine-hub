import assert from "node:assert/strict";
import test from "node:test";
import { defaults, prepareSourceImport, readSourceCsv } from "../src/inventory/recurringImport.ts";

const header = "Bill Reference,Period Start,Period End,Consumption,Unit,Facility\n";
const first = "U-14,2025-04-01,2025-04-30,1000,kWh,Pune";
const profile = { ...defaults.utility, feed: "Pune utility" };
const parse = (rows, existing = [], settings = profile, workspace = "org-a") =>
  prepareSourceImport(readSourceCsv(header + rows), settings, workspace, 2025, existing);

test("A repeat source import skips existing drafts, and changed rows need review", async () => {
  const initial = await parse(first);
  const [row] = initial.drafts;
  assert.equal(row.kg, 675);
  assert.equal(row.end, "2025-04-30");
  assert.equal(row.status, "draft");
  assert.match(row.note, /Pune utility · Ref U-14/);
  assert.deepEqual(await parse(first, initial.drafts), { drafts: [], skipped: 1 });
  await assert.rejects(parse(first.replace("1000", "1250"), initial.drafts), /different data/);
  await assert.rejects(parse(first, [{ ...row, status: "rejected" }]), /rejected/);
  const other = await parse(first, initial.drafts, profile, "org-b");
  assert.notEqual(other.drafts[0].id, row.id);
});

test("Duplicate references within a file require distinct source line IDs", async () => {
  await assert.rejects(parse(first + "\n" + first), /Repeated reference/);
  const table = readSourceCsv(header.trimEnd() + ",Line\n" + first + ",one\n" + first + ",two");
  const { drafts } = await prepareSourceImport(table, {
    ...profile, columns: { ...profile.columns, line: "line" },
  }, "org-a", 2025, []);
  assert.equal(drafts.length, 2);
  assert.notEqual(drafts[0].id, drafts[1].id);
});

test("Source parsing checks fiscal year, period, unit and declared date format", async () => {
  await assert.rejects(parse(first.replace("kWh", "INR")), /Expected kWh/);
  await assert.rejects(parse(first.replace("2025-04-30", "2026-04-01")), /same financial year/);
  await assert.rejects(parse(first.replace("2025-04-30", "2025-04-31")), /Date does not match/);
  await assert.rejects(parse(first.replace("1000", "-100")), /physical consumption/);
  assert.throws(() => readSourceCsv("bill,BILL\n1,2"), /distinct/);
  assert.throws(() => readSourceCsv("bill,date\n1"), /column count/);
  const dmy = await parse("U-14,01/04/2025,30-04-2025,1000,kWh,Pune", [], { ...profile, dateFormat: "dmy" });
  assert.equal(dmy.drafts[0].date, "2025-04-01");
});

test("Mapped accounting bill quantity uses the reviewed physical factor and retains bill references", async () => {
  const input = readSourceCsv("Bill Number,Bill Date,Quantity,Unit,Total\nB-83,2025-04-11,20,L,2000");
  const { drafts } = await prepareSourceImport(input, {
    ...defaults.accounting, feed: "Books fuel bills", facility: "Nashik", factor: "diesel",
  }, "org-a", 2025, []);
  assert.equal(drafts[0].quantity, 20);
  assert.equal(drafts[0].site, "Nashik");
  assert.match(drafts[0].note, /Ref B-83/);
});
