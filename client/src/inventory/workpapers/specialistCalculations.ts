import { amount, optionalAmount, required } from "./calculations.ts";

export type Line = Record<string, string>;

export function billOfMaterials(rootSku: string, rows: Line[]) {
  const root = required(rootSku, "the finished product SKU");
  const assemblies = new Map<string, { component: string; quantity: number; factor: number | null; row: number }[]>();
  const parts = new Set<string>();
  const units = new Map<string, string>();
  for (const [index, line] of rows.entries()) {
    const parent = required(line.parent, "a parent SKU");
    const component = required(line.component, "a component SKU");
    const quantity = amount(line.quantity, "Units per parent", 0.000001);
    const unit = required(line.unit, "a component unit");
    if (units.has(component) && units.get(component) !== unit) {
      throw Error("Use a consistent unit for every component SKU.");
    }
    units.set(component, unit);
    required(line.source, "an evidence or factor reference");
    const factor = optionalAmount(line.factor, "Component factor");
    const edges = assemblies.get(parent) ?? [];
    edges.push({ component, quantity, factor, row: index });
    assemblies.set(parent, edges);
    parts.add(parent);
    parts.add(component);
  }
  if (!assemblies.has(root)) throw Error("No components were entered for the finished product.");
  const visited = new Set<string>();
  const stack = new Set<string>();
  const totals = new Map<string, number>();
  const calculate = (sku: string): number => {
    if (stack.has(sku)) throw Error("The bill of materials contains a circular assembly.");
    const cached = totals.get(sku);
    if (cached !== undefined) return cached;
    stack.add(sku);
    visited.add(sku);
    const value = (assemblies.get(sku) ?? []).reduce((sum, line) => {
      visited.add(line.component);
      const hasChildren = assemblies.has(line.component);
      if (hasChildren && line.factor !== null) throw Error("Leave the factor blank for a subassembly with component rows.");
      if (line.factor === null && !hasChildren) throw Error("Supply a factor for each component without its own rows.");
      return sum + line.quantity * (line.factor ?? calculate(line.component));
    }, 0);
    stack.delete(sku);
    if (!Number.isFinite(value)) throw Error("The calculated footprint exceeds the supported range.");
    totals.set(sku, value);
    return value;
  };
  const kg = calculate(root);
  if (visited.size !== parts.size) throw Error("Every component row must belong to the finished product.");
  return { kg, assemblies: totals.size };
}

export function lifeCycle(outputText: string, rows: Line[]) {
  const output = amount(outputText, "Functional units produced", 0.000001);
  if (!rows.length) throw Error("Add at least one lifecycle input.");
  const totals = { climate: 0, energy: 0, water: 0 };
  const missing = { climate: 0, energy: 0, water: 0 };
  const stages = new Set<string>();
  for (const line of rows) {
    const stage = required(line.stage, "a lifecycle stage");
    required(line.input, "an activity or material");
    required(line.unit, "an activity unit");
    required(line.source, "a factor and source reference");
    stages.add(stage);
    const quantity = amount(line.quantity, "Activity quantity", 0.000001);
    for (const metric of ["climate", "energy", "water"] as const) {
      const factor = optionalAmount(line[metric], metric + " factor");
      if (factor === null) missing[metric]++;
      else totals[metric] += quantity * factor;
    }
  }
  return {
    stages: stages.size,
    kg: missing.climate ? null : totals.climate / output,
    mj: missing.energy ? null : totals.energy / output,
    litres: missing.water ? null : totals.water / output,
  };
}

export function portfolio(rows: Line[]) {
  if (!rows.length) throw Error("Add at least one portfolio exposure.");
  const seen = new Set<string>();
  let financed = 0;
  const exposureByCurrency = new Map<string, number>();
  const weightedQualityByCurrency = new Map<string, number>();
  for (const row of rows) {
    const id = required(row.exposureId, "an exposure reference");
    if (seen.has(id)) throw Error("Each exposure reference must be unique.");
    seen.add(id);
    required(row.borrower, "a borrower or holding");
    required(row.method, "the attribution method and denominator basis");
    required(row.source, "a source for the annual emissions");
    const currency = row.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw Error("Enter a three-letter currency for both financial values.");
    const balance = amount(row.balance, "Outstanding balance");
    const denominator = amount(row.denominator, "Attribution denominator", 0.000001);
    if (balance > denominator) throw Error("An exposure cannot exceed its attribution denominator.");
    const quality = amount(row.quality, "Data quality score", 1, 5);
    if (!Number.isInteger(quality)) throw Error("Use a whole data quality score from 1 to 5.");
    const emissions = amount(row.emissions, "Borrower emissions");
    financed += emissions * (balance / denominator);
    exposureByCurrency.set(currency, (exposureByCurrency.get(currency) ?? 0) + balance);
    weightedQualityByCurrency.set(currency, (weightedQualityByCurrency.get(currency) ?? 0) + quality * balance);
  }
  const qualityWeighted = exposureByCurrency.size === 1 ? [...weightedQualityByCurrency.values()][0] : 0;
  const singleExposure = exposureByCurrency.size === 1 ? [...exposureByCurrency.values()][0] : 0;
  return { financed, exposureByCurrency, weightedQuality: singleExposure ? qualityWeighted / singleExposure : null };
}

export function climateStress(rows: Line[]) {
  if (!rows.length) throw Error("Add at least one stress exposure.");
  let currency: string | undefined;
  let baseline = 0;
  let stressed = 0;
  for (const row of rows) {
    required(row.exposure, "an exposure or portfolio segment");
    required(row.basis, "a scenario assumption or source");
    const code = row.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || (currency && currency !== code)) throw Error("Use one three-letter currency throughout this scenario.");
    currency = code;
    const exposure = amount(row.balance, "Exposure at default");
    const probability = amount(row.pd, "Baseline probability of default (%)", 0, 100);
    const shocked = amount(row.stressPd, "Stressed probability of default (%)", 0, 100);
    const loss = amount(row.lgd, "Loss given default (%)", 0, 100);
    const stressLoss = amount(row.stressLgd, "Stressed loss given default (%)", 0, 100);
    baseline += exposure * probability * loss / 10_000;
    stressed += exposure * shocked * stressLoss / 10_000;
  }
  return { baseline, stressed, change: stressed - baseline, currency };
}

export function lendingTargets(rows: Line[]) {
  if (!rows.length) throw Error("Add at least one loan KPI.");
  let met = 0;
  let measured = 0;
  for (const row of rows) {
    required(row.loan, "a loan reference");
    required(row.kpi, "a KPI definition and unit");
    required(row.due, "a target period or review date");
    required(row.source, "a KPI evidence or contract reference");
    if (row.direction !== "at-least" && row.direction !== "at-most")
      throw Error("Use at-least or at-most for each target direction.");
    const target = amount(row.target, "KPI target");
    const actual = optionalAmount(row.actual, "Measured KPI");
    if (actual === null) continue;
    measured++;
    if (row.direction === "at-least" ? actual >= target : actual <= target) met++;
  }
  return { met, missed: measured - met, unmeasured: rows.length - measured };
}

export function cbamBudget(rows: Line[]) {
  if (!rows.length) throw Error("Add at least one shipment scenario.");
  let total = 0;
  let currency: string | undefined;
  for (const row of rows) {
    required(row.shipment, "a shipment reference");
    required(row.basis, "a certificate quantity and price source");
    const code = row.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || (currency && currency !== code)) throw Error("Use one three-letter currency throughout this budget.");
    currency = code;
    const certificates = amount(row.certificates, "Estimated payable certificates");
    const price = amount(row.price, "Scenario price per certificate");
    const adjustment = amount(row.adjustment, "Budget offset in the same currency");
    if (adjustment > certificates * price) throw Error("A budget offset cannot exceed the gross scenario cost.");
    total += certificates * price - adjustment;
  }
  return { total, currency };
}

export function ecoDesign(outputText: string, rows: Line[]) {
  const output = amount(outputText, "Comparable functional units", 0.000001);
  const alternatives = { baseline: 0, proposed: 0 };
  const counts = { baseline: 0, proposed: 0 };
  for (const row of rows) {
    const scenario = row.scenario;
    if (scenario !== "baseline" && scenario !== "proposed") throw Error("Select a scenario for each input.");
    required(row.input, "an activity or component");
    required(row.unit, "an activity unit");
    required(row.source, "the factor and source reference");
    alternatives[scenario] += amount(row.quantity, "Scenario input quantity") * amount(row.factor, "Emission factor");
    counts[scenario]++;
  }
  if (!counts.baseline || !counts.proposed) throw Error("Document at least one input for each scenario.");
  const baseline = alternatives.baseline / output;
  const proposed = alternatives.proposed / output;
  return { baseline, proposed, avoided: baseline - proposed, reduction: baseline > 0 ? (baseline - proposed) / baseline * 100 : null };
}
