import assert from "node:assert/strict";
import test from "node:test";
import { compareFilingValue } from "../src/inventory/reports/xbrl.ts";

test("XBRL comparisons use declared accuracy and retain exact numeric values", () => {
  const compare = (expected, value, decimals) =>
    compareFilingValue(expected, { value, decimals });
  assert.equal(compare("520.560", "520.56", "INF"), "Exact match");
  assert.equal(compare("0.0005", "5E-4", "INF"), "Exact match");
  assert.equal(compare("520.56", "521", "0"), "Within declared rounding");
  assert.equal(compare("-149", "-100", "-2"), "Within declared rounding");
  assert.equal(compare("520.5", "521", "0"), "Different");
  assert.equal(compare("520.56", "521", "INF"), "Different");
  assert.equal(compare("999999999999999999", "1000000000000000000", "INF"), "Different");
  assert.equal(compare("", "0", "0"), "Unavailable");
});
