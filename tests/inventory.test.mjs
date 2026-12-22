import test from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import {
  calculate,
  factors,
  change,
  makeItem,
  summarize,
  yearOf,
  monthOf,
} from "../src/inventory/model.ts";
import { sample, demoYear } from "../src/inventory/sample.ts";
import { auditCsv, parseBatch, template } from "../src/inventory/csv.ts";
const item = (key, value = 1000, date = "2025-04-01") =>
  makeItem(
    factors(yearOf(date)).find((f) => f.key === key),
    value,
    date,
    "HQ",
    "",
  );
test("April–March boundaries use civil dates", () => {
  assert.equal(yearOf("2025-03-31"), 2024);
  assert.equal(monthOf("2025-03-31"), 11);
  assert.equal(yearOf("2025-04-01"), 2025);
  assert.equal(monthOf("2025-04-01"), 0);
});
test("Grid factors follow the activity FY. Later years disclose the proxy.", () => {
  assert.equal(item("grid", 1000, "2025-03-31").kg, 710);
  assert.equal(item("grid").kg, 675);
  assert.match(factors(2026)[0].source, /proxy/);
});
test("Validate quantities and rates without rejecting actual zero factors", () => {
  for (const n of [0, NaN, Infinity, -1, 1e13])
    assert.throws(() => calculate(n, 1));
  for (const n of [null, NaN, Infinity, -1])
    assert.throws(() => calculate(1, n));
  assert.equal(calculate(1, 0), 0);
  assert.throws(() => item("grid", 1, "2025-02-29"));
  assert.throws(() => item("diesel", 1, "2099-12-01"));
});
test("Store kg, include drafts, exclude rejections and isolate years", () => {
  const rows = [
    item("grid"),
    item("diesel"),
    item("landfill"),
    item("grid", 500, "2025-03-28"),
    { ...item("gas"), status: "rejected" },
  ];
  const s = summarize(rows, 2025);
  assert.deepEqual(s.byScope, [2661.55, 675, 520.5327]);
  assert.equal(s.rows.length, 3);
  assert.equal(s.coverage, 1);
  assert.equal(summarize(rows, 2024).total, 355);
  assert.ok(Math.abs(s.total / 1000 - 3.8570827) < 1e-10);
  assert.equal(change(s, summarize(rows, 2024)), null);
});
test("Annual comparison and charts reconcile with demo entries", () => {
  const rows = sample(),
    s = summarize(rows, demoYear),
    prev = summarize(rows, demoYear - 1);
  assert.equal(s.rows.length, 72);
  assert.equal(change(s, prev).toFixed(1), "-12.6");
  assert.equal(change(s, summarize([], 2024)), null);
  for (const series of [
    s.monthly.flatMap((m) => m.values),
    s.byScope,
    s.categories.map((c) => c.kg),
  ]) {
    assert.ok(Math.abs(series.reduce((a, b) => a + b, 0) - s.total) < 1e-7);
  }
});
test("Import the template and handle quoted commas", () => {
  const rows = parseBatch(
    template(2025).replace("Office", '"Pune, India"'),
    2025,
    [],
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].site, "Pune, India");
  assert.equal(rows[0].kg, 675);
  assert.equal(rows[1].kg, 53.231);
});
test("A quoted comma cannot merge two required CSV headers", () => {
  const malformed = template(2025).replace("date,activity", '"date,activity"');
  assert.throws(() => parseBatch(malformed, 2025, []), /six columns/);
});
test("Reject a whole batch on a single invalid or duplicate row", () => {
  const data = template(2025);
  for (const change of [
    ["diesel", "unknown"],
    ["kWh", "MWh"],
    ["1000", "0"],
    ["1000", "1e13"],
    ["04-01", "02-30"],
  ]) {
    assert.throws(() => parseBatch(data.replace(...change), 2025, []), /Row/);
  }
  assert.throws(() => parseBatch(data, 2024, []), /FY/);
  assert.throws(
    () => parseBatch(data, 2025, parseBatch(data, 2025, [])),
    /Duplicate/,
  );
  assert.throws(
    () => parseBatch(data + "\r\n" + data.split("\r\n")[1], 2025, []),
    /Duplicate/,
  );
});
test("CSV retains factor snapshots, demo provenance and formula safety", () => {
  const row = { ...item("grid"), note: "=2+3", site: "Mumbai, India" };
  const csv = auditCsv(summarize([row], 2025), "@Example", true);
  const [entry] = Papa.parse(csv, { header: true }).data;
  assert.equal(entry.inventory, "DEMO");
  assert.equal(entry.facility, "Mumbai, India");
  assert.equal(entry.reference, "'=2+3");
  assert.equal(entry.organization, "'@Example");
  assert.equal(entry.t_co2e, "0.675");
  assert.equal(entry.source, row.factor.source);
});
import { backupText, restoreText } from "../src/inventory/backup.ts";
test("Restore historical rates and reject corrupt or duplicated backup records", () => {
  const rows = [item("grid"), item("grid", 150, "2025-03-31")];
  const backup = backupText("Facility A", rows);
  assert.deepEqual(restoreText(backup), { name: "Facility A", rows });
  assert.throws(() =>
    restoreText(backupText("Facility B", [{ ...rows[0], kg: 400 }])),
  );
  assert.throws(() =>
    restoreText(backupText("Facility B", [rows[0], rows[0]])),
  );
  assert.throws(() => restoreText("{{"));
});
