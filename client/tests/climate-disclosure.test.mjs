import assert from "node:assert/strict";
import test from "node:test";
import { blank } from "../supabase/functions/issue-inventory/core.ts";
import { climateMetrics } from "../src/inventory/reports/climateDisclosure.ts";

test("climate crosswalk separates Scope 2 methods, missing scopes and documented zero", () => {
  const source = (scope) => ({ factor: { scope } });
  const pack = {
    org: "Fixture", year: 2025,
    profile: { ...blank(2025), market: "0", marketNote: "Matched contract and evidence" },
    rows: [source(1), source(2), source(3)],
  };
  const inventory = { scopes: [10, 5, 2], invalid: [] };
  assert.deepEqual(climateMetrics("ifrs-s2", pack, inventory).map((row) => row.value), [10, 5, 2]);
  assert.deepEqual(climateMetrics("esrs-e1", pack, inventory).map((row) => row.value), [10, 5, 2, 0, 17, 12]);
  assert.deepEqual(climateMetrics("esrs-e1", { ...pack, rows: pack.rows.slice(0, 2) }, inventory)
    .map((row) => row.value), [10, 5, null, 0, null, null]);
  const undocumentedMarket = { ...pack, profile: { ...pack.profile, marketNote: "" } };
  assert.deepEqual(climateMetrics("esrs-e1", undocumentedMarket, { ...inventory, invalid: [source(1)] })
    .map((row) => row.value), [null, 5, 2, null, null, null]);
});
