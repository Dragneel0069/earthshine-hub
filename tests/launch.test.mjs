import test from "node:test";
import assert from "node:assert/strict";
import { extractBill } from "../src/inventory/recognition.ts";
import { factors } from "../supabase/functions/issue-inventory/library.ts";
test("CEA v22 Appendix B · kg CO2 per GJ GCV with oxidation included", () => {
  const gens = factors(2025).filter((r) => r.key.startsWith("cea-"));
  assert.deepEqual(
    gens.map((r) => r.rate),
    [90.6, 85.2, 100.5, 49.4, 71.9, 69.1, 66],
  );
  assert.ok(
    gens.every(
      (f) => f.scope === 1 && f.unit === "GJ" && f.source.includes("CO₂ only"),
    ),
  );
  assert.equal(factors(2025).find((f) => f.key === "diesel").unit, "L");
});
test("Bill quantities keep the fuel and units, exclude cash totals and deduplicate", () => {
  for (const [input, expected] of [
    ["Power 1,200 kWh, 1,200 Units", ["grid", "1200"]],
    ["HSD 14.5 L", ["diesel", "14.5"]],
    ["Petrol 2 Litres", ["petrol", "2"]],
    ["LPG 14.2 kg", ["lpg", "14.2"]],
  ]) {
    const parsed = extractBill(input);
    assert.equal(parsed.length, 1);
    assert.deepEqual([parsed[0].key, parsed[0].quantity], expected);
  }
  assert.deepEqual(extractBill("Amount INR 19,999.00, 0 kWh, flour 60 kg"), []);
});
