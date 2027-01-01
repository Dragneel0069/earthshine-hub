import test from "node:test";
import assert from "node:assert/strict";
import { sample, demoYear } from "../src/inventory/sample.ts";
import { change, summarize } from "../src/inventory/model.ts";
import {
  assess,
  demoProfile,
  disclosures,
  requirements,
} from "../supabase/functions/issue-inventory/core.ts";
const demo = sample(),
  year = demoYear;
const current = summarize(demo, year);
function inventory() {
  const profile = demoProfile(year);
  const rows = current.rows.map((r) => ({
    ...r,
    proof: { kind: "estimate", note: "Illustration only" },
  }));
  profile.requirements = requirements(rows);
  profile.screening.fill("No records available");
  return { org: "Example", year, rows, profile, baseline: null };
}
test("One missing source month blocks issue even when the year has 12 months", () => {
  const p = inventory();
  assert.deepEqual(assess(p).errors, []);
  p.rows.splice(
    p.rows.findIndex((r) => r.factor.key === "grid" && r.date.includes("-03-")),
    1,
  );
  const s = summarize(p.rows, year);
  assert.equal(s.coverage, 12);
  assert.equal(change(s, summarize(demo, year - 1)), null);
  const a = assess(p);
  assert.equal(a.covered, 71);
  assert.equal(a.expected, 72);
  assert.deepEqual(a.checks.find((c) => c.scope === 2).missing, [11]);
  p.profile.requirements.push({
    site: "Missing site",
    label: "Transport",
    scope: 3,
    due: [0, 3],
  });
  assert.equal(assess(p).missing, 3);
});
test("Factor substitutions, missing proof, duplicate rows and unassessed categories block issue", () => {
  const p = inventory();
  p.rows[0].factor = { ...p.rows[0].factor, source: "Unverified 2025" };
  p.rows[0].proof = null;
  p.rows.push(p.rows[1]);
  p.profile.screening.fill("");
  const a = assess(p);
  assert.equal(a.duplicates.length, 1);
  assert.equal(a.invalid.length, 1);
  assert.equal(a.unresolved.length, 1);
  assert.equal(a.unscreened, 12);
});
test("Scope, quality and disclosure figures reconcile without substituting zero for a missing denominator", () => {
  const p = inventory();
  p.rows[0].proof = { kind: "primary", hash: "abc" };
  const a = assess(p);
  assert.equal(a.primary, 1);
  assert.equal(a.estimated, 71);
  assert.equal(a.scopes[1], 520.56);
  assert.ok(Math.abs(a.total - 1193.92082724) < 1e-7);
  assert.ok(Math.abs(a.proxy + a.scopes[1] - a.total) < 1e-7);
  assert.ok(
    Math.abs(a.scope3.reduce((n, c) => n + c.total, 0) - a.scopes[2]) < 1e-7,
  );
  const metrics = disclosures(p, a);
  assert.equal(
    metrics.find((r) => r[1] === "Scopes 1 + 2 / PPP-adjusted revenue")[2],
    "",
  );
  assert.ok(
    Math.abs(
      +metrics.find((r) => r[1] === "Scopes 1 + 2 / revenue")[2] -
        (a.scopes[0] + a.scopes[1]) / 160000000,
    ) < 1e-15,
  );
});
test("Missing activity and an entered zero are distinct in disclosure exports", () => {
  const pack = inventory();
  pack.rows = [];
  const blank = disclosures(pack);
  assert.ok(blank.every((r) => r[2] === ""));
  const record = current.rows.find((r) => r.factor.scope === 2);
  pack.rows = [{ ...record, kg: 0, factor: { ...record.factor, rate: 0 } }];
  const value = (label) => disclosures(pack).find((r) => r[1] === label)[2];
  assert.equal(value("Scope 1"), "");
  assert.equal(value("Scope 2 location-based"), "0");
  assert.equal(value("Scopes 1 + 2 / revenue"), "");
  assert.equal(value("All entered scopes / revenue"), "0");
});

test("Resource disclosures distinguish zero from missing inputs and calculate intensities", () => {
  const p = inventory();
  const old = disclosures(p);
  p.profile.ppp = "2000";
  p.profile.production = "20";
  p.profile.unit = "part";
  p.profile.resources = {
    renewableEnergy: "0",
    nonRenewableEnergy: "40",
    energy: "Annual meter and fuel reconciliation",
    waterWithdrawal: "18",
    water: "Calibrated site meter",
    wasteGenerated: "2",
  };
  const byLabel = Object.fromEntries(disclosures(p).map((row) => [row[1], row[2]]));
  assert.equal(byLabel["Renewable share"], "0");
  assert.equal(byLabel["Total energy consumed"], "40");
  assert.equal(byLabel["Energy intensity / PPP-adjusted turnover"], "0.02");
  assert.equal(byLabel["Water consumption"], "");
  assert.equal(byLabel["Water consumption intensity / physical output"], "");
  assert.equal(byLabel["Waste intensity / physical output"], "0.1");
  assert.ok(assess(p).errors.some((message) => message.startsWith("Waste figures")));
  assert.equal(disclosures({ ...p, profile: { ...inventory().profile } }).length, old.length);
});

test("BRSR destination and waste breakdowns calculate totals only when complete", () => {
  const p = inventory();
  p.profile.resources = {
    discharge: "Discharge register",
    dischargeSurface: "20",
    dischargeGround: "0",
    dischargeSea: "0",
    dischargeThirdParty: "10",
    dischargeOther: "0",
    wasteDisposal: "Waste manifests",
    wasteIncinerated: "1",
    wasteLandfilled: "0",
    wasteComposition: "Waste register",
    plasticWaste: "0.3",
    electronicWaste: "0",
  };
  const rows = disclosures(p);
  const value = (label) => rows.find((row) => row[1] === label)?.[2];
  assert.equal(value("Total water discharged across destinations"), "30");
  assert.equal(value("Discharge to groundwater"), "0");
  assert.equal(value("Total waste disposed of across methods"), "");
  assert.equal(value("Waste generated across reported categories"), "");
  assert.deepEqual(assess(p).errors, []);
});
