import assert from "node:assert/strict";
import test from "node:test";
import { embeddedEmissions, footprint, projectEconomics, roadmap } from "../src/inventory/workpapers/calculations.ts";
import { quantityAnomalies, suggestFactors } from "../src/inventory/workpapers/dataQuality.ts";
import { planAbsoluteTarget, compareBenchmark } from "../src/inventory/workpapers/targets.ts";
import { consolidate } from "../src/inventory/workpapers/consolidation.ts";
import { matchElectricity } from "../src/inventory/workpapers/electricity.ts";
import { factors } from "../supabase/functions/issue-inventory/library.ts";

test("Product footprints allocate each input before dividing by usable output", () => {
  const material = { stage: "Materials", label: "Steel", quantity: "100", unit: "kg", factor: "2", share: "25", source: "Supplier LCA 2026" };
  const electricity = { ...material, label: "Electricity", stage: "Production", quantity: "50", unit: "kWh", factor: "0.5", share: "100" };
  const result = footprint("25", [material, electricity]);
  assert.equal(result.total, 75);
  assert.equal(result.intensity, 3);
  assert.throws(() => footprint("0", [material]), /output/);
  assert.throws(() => footprint("1", [{ ...material, share: "101" }]), /allocation/);
  assert.throws(() => footprint("1", [{ ...material, source: "" }]), /source/);
});

test("CBAM shipment calculation applies embedded intensity to net mass and treats indirect separately", () => {
  const shipment = { mass: "12.5", direct: "2", indirect: "0.4", includeIndirect: true };
  assert.equal(embeddedEmissions(shipment).total, 30);
  const direct = embeddedEmissions({ ...shipment, includeIndirect: false });
  assert.equal(direct.indirectTotal, null);
  assert.equal(direct.total, 25);
  assert.throws(() => embeddedEmissions({ ...shipment, indirect: "" }), /Indirect/);
});

test("Economics calculate net savings, payback and first-year ROI at the recorded terms", () => {
  const estimate = { start: "2027", investment: "1000", annualCost: "100", annualSavings: "700", tonnes: "9" };
  assert.deepEqual(projectEconomics(estimate), { net: 600, tonnes: 9, payback: 1000 / 600, roi: -40 });
  assert.equal(projectEconomics({ ...estimate, annualSavings: "0" }).payback, null);
  assert.equal(projectEconomics({ ...estimate, investment: "0" }).roi, null);
  const plans = roadmap(2026, 10, [{ start: 2028, tonnes: 12, net: 600 }], 3);
  assert.equal(plans[0].projected, 10);
  assert.equal(plans[1].projected, null);
  assert.equal(plans[1].exceedsBaseline, true);
});

const grid = factors(2025).find(({ key }) => key === "grid");
const row = (site, date, quantity) => ({ site, date, quantity, factor: grid });

test("Factor suggestions use the selected library, unit and relevant text", () => {
  const library = factors(2025);
  assert.equal(suggestFactors(library, "April power bill", "kWh")[0].key, "grid");
  assert.equal(suggestFactors(library, "April diesel", "L")[0].key, "diesel");
  assert.deepEqual(suggestFactors(library, "April diesel", "kWh"), []);
  assert.deepEqual(suggestFactors(library, ""), []);
});

test("Monthly screening groups comparable facilities and requires enough observations", () => {
  const samples = [4, 5, 6, 7, 8, 9].map((month) =>
    row("Pune", "2025-0" + month + "-01", month === 8 ? 450 : 100));
  assert.deepEqual(quantityAnomalies(samples.slice(0, 5)), []);
  const [outlier] = quantityAnomalies([...samples, row("Delhi", "2025-08-01", 1000)]);
  assert.equal(outlier.month, "2025-08");
  assert.equal(outlier.baseline, 100);
  assert.equal(outlier.quantity, 450);
});

test("Market-based instrument claims are limited by facility and duplicate references", () => {
  const inventory = [row("Pune", "2025-04-01", 1000), row("Delhi", "2025-04-01", 100)];
  const claim = { type: "Certificate", reference: "REG-123", facility: "Pune", kwh: "800",
    factor: "0.1", evidence: "Retired, eligible certificate", eligible: true };
  const matched = matchElectricity(inventory, [claim], "0.5", "Residual data");
  assert.equal(matched.matched, 800);
  assert.equal(matched.unmatched, 300);
  assert.equal(matched.total, 0.23);
  assert.throws(() => matchElectricity(inventory, [{ ...claim, facility: "Delhi" }], "0.5", "Residual"), /exceed/);
  assert.throws(() => matchElectricity(inventory, [claim, claim], "0.5", "Residual"), /more than once/);
  const pending = matchElectricity(inventory, [{ ...claim, eligible: false }], "0.5", "Residual");
  assert.equal(pending.pending, 1);
  assert.equal(pending.matched, 0);
});

test("Group consolidation applies equity shares and documented eliminations with missing scopes visible", () => {
  const units = [
    { organization: "A", reportId: "a1", scopes: [100, 20, null], ownership: "100" },
    { organization: "B", reportId: "b1", scopes: [80, 50, 40], ownership: "50" },
  ];
  const equity = consolidate(units, "equity", ["10", "", ""]);
  assert.deepEqual(equity.scopes.map(({ result }) => result), [130, 45, 20]);
  assert.equal(equity.total, null);
  assert.equal(equity.scopes[2].missing, 1);
  const complete = consolidate([{ ...units[0], scopes: [100, 20, 0] }, units[1]], "control", ["", "10", ""]);
  assert.equal(complete.total, 280);
  assert.throws(() => consolidate(units, "equity", ["141", "", ""]), /exceeds/);
  assert.throws(() => consolidate([units[0], units[0]], "control", ["", "", ""]), /one inventory/);
});

test("Target planning models a linear path and preserves missing scope data", () => {
  const input = { baselineYear: 2025, targetYear: "2027", gross: 100, covered: "100", reduction: "40",
    observed: [{ year: 2026, total: 85 }, { year: 2027, total: null }] };
  const full = planAbsoluteTarget(input);
  assert.equal(full.target, 60);
  assert.deepEqual(full.trajectory.map((p) => [p.ceiling, p.actual, p.variance]), [[100, 100, 0], [80, 85, 5], [60, null, null]]);
  const partial = planAbsoluteTarget({ ...input, covered: "75" });
  assert.equal(partial.coverage, 75);
  assert.equal(partial.trajectory[1].actual, null);
  assert.throws(() => planAbsoluteTarget({ ...input, gross: null }), /every selected scope/);
  assert.throws(() => planAbsoluteTarget({ ...input, covered: "101" }), /exceed/);
  assert.throws(() => planAbsoluteTarget({ ...input, targetYear: "2025" }), /after the baseline/);
});

test("Benchmark comparisons preserve signed differences and avoid division by zero", () => {
  assert.deepEqual(compareBenchmark(60, "30", "2.5"), { denominator: 30, intensity: 2, reference: 2.5, difference: -0.5, differencePercent: -20 });
  assert.equal(compareBenchmark(60, "30", "0").differencePercent, null);
  assert.throws(() => compareBenchmark(60, "0", "2"), /output/);
  assert.throws(() => compareBenchmark(null, "30", "2"), /every selected scope/);
});
