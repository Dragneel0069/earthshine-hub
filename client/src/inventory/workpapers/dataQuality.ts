import type { Entry } from "../../../supabase/functions/issue-inventory/core.ts";
import type { Factor } from "../../../supabase/functions/issue-inventory/library.ts";

const aliases: Record<string, string[]> = {
  grid: ["power bill", "utility bill", "purchased electricity", "electricity"],
  diesel: ["diesel", "hsd"], petrol: ["petrol", "gasoline"],
  gas: ["natural gas", "png"], lpg: ["lpg", "propane"],
  flight: ["flight", "air travel"], rail: ["rail", "train"],
  freight: ["truck freight", "road freight", "freight"],
};
const normalize = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, " ").trim();

export function suggestFactors(factors: Factor[], description: string, physicalUnit = "") {
  const phrase = normalize(description);
  if (phrase.length < 3) return [];
  const unit = physicalUnit.toLowerCase().trim();
  return factors
    .filter((factor) => factor.rate !== null && (!unit || factor.unit.toLowerCase() === unit))
    .map((factor) => {
      const label = normalize(factor.label);
      const terms = [label, ...aliases[factor.key] || []];
      const score = terms.reduce((best, term) => {
        if (term === phrase) return Math.max(best, 10 + term.length);
        if ((" " + phrase + " ").includes(" " + term + " ")) return Math.max(best, 5 + term.length);
        return best;
      }, 0);
      return { factor, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ factor }) => factor);
}

function median(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

export function quantityAnomalies(rows: Entry[]) {
  const groups = new Map<string, { site: string; factor: Entry["factor"]; series: Map<string, number> }>();
  for (const row of rows) {
    if (!row.site.trim() || row.status === "rejected" ||
      !Number.isFinite(row.quantity) || row.quantity <= 0) continue;
    const month = row.date.slice(0, 7);
    if ((row.end || row.date).slice(0, 7) !== month) continue;
    const key = JSON.stringify([row.site.trim().toLowerCase(), row.factor.scope,
      row.factor.key, row.factor.label, row.factor.unit]);
    const group = groups.get(key) || { site: row.site, factor: row.factor, series: new Map<string, number>() };
    group.series.set(month, (group.series.get(month) || 0) + row.quantity);
    groups.set(key, group);
  }
  return Array.from(groups.values()).flatMap(({ site, factor, series }) => {
    if (series.size < 6) return [];
    return Array.from(series).flatMap(([month, quantity]) => {
      const other = Array.from(series).filter(([m]) => m !== month).map(([, q]) => q);
      const baseline = median(other);
      const dispersion = median(other.map((q) => Math.abs(q - baseline)));
      const deviation = Math.abs(quantity - baseline);
      return deviation > Math.max(0.5 * baseline, 4.45 * dispersion)
        ? [{ site, label: factor.label, unit: factor.unit, month, quantity, baseline, deviation: deviation / baseline }]
        : [];
    });
  }).sort((a, b) => b.deviation - a.deviation);
}
