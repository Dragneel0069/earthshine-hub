import assert from "node:assert/strict";
import test from "node:test";
import { assess, blank, demoProfile } from "../supabase/functions/issue-inventory/core.ts";

test("ISO reporting checks require purpose, users and defensible inclusion criteria", () => {
  const year = 2025;
  const pack = { org: "Example", year, rows: [], baseline: null, profile: blank(year) };
  const hasIsoError = (profile) => assess({ ...pack, profile }).errors.some((error) => error.includes("ISO 14064-1"));
  const complete = demoProfile(year);
  assert.equal(hasIsoError(pack.profile), true);
  assert.equal(hasIsoError({ ...complete, isoUsers: undefined }), true);
  assert.equal(hasIsoError({ ...complete, isoSignificance: " ".repeat(20) }), true);
  assert.equal(hasIsoError({ ...complete, isoPurpose: "x".repeat(501) }), true);
  assert.equal(hasIsoError(complete), false);
});
