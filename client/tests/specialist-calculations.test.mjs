import assert from "node:assert/strict";
import test from "node:test";
import { billOfMaterials, cbamBudget, climateStress, ecoDesign, lendingTargets, lifeCycle, portfolio } from "../src/inventory/workpapers/specialistCalculations.ts";
import { meterActivityBatch } from "../src/inventory/meterFeed.ts";
import { prepareActivityFeed } from "../src/inventory/activityFeed.ts";

const edge = (parent, component, quantity, factor, unit = "each") => ({
  parent, component, quantity, factor, unit, source: "supplier evidence 2025",
});

test("BOM rolls up nested assemblies, detects cycles and rejects mixed component units", () => {
  const rows = [edge("A", "B", "2", ""), edge("B", "C", "3", "4")];
  assert.deepEqual(billOfMaterials("A", rows), { kg: 24, assemblies: 2 });
  assert.throws(() => billOfMaterials("A", [edge("A", "B", "2", ""), edge("B", "A", "1", "")]), /circular/);
  assert.throws(() => billOfMaterials("A", [...rows, edge("A", "C", "1", "4", "kg")]), /consistent unit/);
  assert.throws(() => billOfMaterials("A", [...rows, edge("X", "Y", "1", "1")]), /belong/);
});

test("lifecycle impact leaves missing factors blank and retains documented zero", () => {
  const row = { stage: "Use", input: "Electricity", unit: "kWh", quantity: "10", climate: "2", energy: "", water: "0", source: "verified factor" };
  assert.deepEqual(lifeCycle("5", [row]), { stages: 1, kg: 4, mj: null, litres: 0 });
  const design = { input: "Material", unit: "kg", source: "factor" };
  assert.deepEqual(ecoDesign("2", [
    { ...design, scenario: "baseline", quantity: "10", factor: "1" },
    { ...design, scenario: "proposed", quantity: "4", factor: "2" },
  ]), { baseline: 5, proposed: 4, avoided: 1, reduction: 20 });
});

test("portfolio attribution avoids cross-currency exposure aggregation and duplicated assets", () => {
  const base = { borrower: "A", method: "Balance / documented valuation", currency: "INR", balance: "25",
    denominator: "100", emissions: "400", quality: "2", source: "issued report" };
  const row = { ...base, exposureId: "loan-a" };
  assert.equal(portfolio([row]).financed, 100);
  assert.equal(portfolio([row]).weightedQuality, 2);
  const mixed = portfolio([row, { ...row, exposureId: "loan-b", currency: "USD" }]);
  assert.equal(mixed.financed, 200);
  assert.equal(mixed.weightedQuality, null);
  assert.throws(() => portfolio([row, row]), /unique/);
});

test("stress, lending and certificate scenarios calculate only documented inputs", () => {
  const exposure = { exposure: "Segment", basis: "Scenario", currency: "INR", balance: "1000", pd: "10",
    lgd: "20", stressPd: "20", stressLgd: "30" };
  assert.deepEqual(climateStress([exposure]), { baseline: 20, stressed: 60, change: 40, currency: "INR" });
  assert.throws(() => climateStress([exposure, { ...exposure, currency: "EUR" }]), /one/);
  const target = { loan: "Loan", kpi: "Use of clean power", due: "2026", source: "Contract", direction: "at-least", target: "20" };
  assert.deepEqual(lendingTargets([{ ...target, actual: "20" }, { ...target, actual: "" }]), { met: 1, missed: 0, unmeasured: 1 });
  const budget = { shipment: "Shipment", basis: "Scenario register", currency: "EUR", certificates: "6", price: "80", adjustment: "50" };
  assert.deepEqual(cbamBudget([budget]), { total: 430, currency: "EUR" });
});

test("meter intake derives stable draft identity and handles Indian financial year boundaries", async () => {
  const organizationId = "10000000-0000-4000-8000-000000000001";
  const reading = { meterId: "m1", facility: "Pune", startUtc: "2025-03-31T18:30:00Z", kWh: 5 };
  const batch = meterActivityBatch({ organizationId, readings: [reading] }, Date.parse("2025-04-01"));
  assert.equal(batch.year, 2025);
  assert.equal(batch.records[0].start, "2025-04-01");
  const first = await prepareActivityFeed(batch);
  const second = await prepareActivityFeed(batch);
  assert.equal(first.drafts[0].id, second.drafts[0].id);
  assert.throws(() => meterActivityBatch({ organizationId, readings: [{ ...reading, startUtc: "2025-03-31T18:14:00Z" }] }, Date.parse("2025-04-01")), /15-minute/);
  assert.throws(() => meterActivityBatch({ organizationId, readings: [reading] }, Date.parse("2025-03-31T18:31:00Z")), /complete/);
  assert.throws(() => meterActivityBatch({ organizationId, readings: [reading, { ...reading, startUtc: "2025-03-31T18:15:00Z" }] }, Date.parse("2025-04-01")), /financial years/);
});
