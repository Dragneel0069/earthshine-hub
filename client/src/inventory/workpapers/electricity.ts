import type { Entry } from "../../../supabase/functions/issue-inventory/core.ts";
import { amount, required } from "./calculations.ts";

export type Instrument = {
  type: "Certificate" | "Power purchase agreement";
  reference: string; facility: string; kwh: string; factor: string;
  evidence: string; eligible: boolean;
};

export function electricityBySite(rows: Entry[]) {
  const result = new Map<string, number>();
  for (const row of rows.filter(({ factor }) => factor.scope === 2)) {
    if (row.factor.unit.toLowerCase() !== "kwh" || !row.site.trim() ||
      !Number.isFinite(row.quantity) || row.quantity <= 0)
      throw Error("The register needs purchased electricity records in kWh with named facilities.");
    result.set(row.site, (result.get(row.site) || 0) + row.quantity);
  }
  return result;
}

export function matchElectricity(rows: Entry[], instruments: Instrument[], residual: string, residualSource: string) {
  const remaining = electricityBySite(rows);
  if (!remaining.size) throw Error("Add purchased electricity records to this inventory first.");
  const used = new Set<string>();
  const pending = instruments.filter((instrument) => !instrument.eligible).length;
  const confirmed = instruments.filter((instrument) => instrument.eligible).map((instrument) => {
    const reference = required(instrument.reference, "every confirmed instrument reference").toLowerCase();
    required(instrument.evidence, "the evidence and eligibility basis for each confirmed instrument");
    if (used.has(reference)) throw Error("A confirmed reference appears more than once. Check overlapping claims.");
    used.add(reference);
    const supply = remaining.get(instrument.facility);
    if (supply === undefined) throw Error("Choose a recorded facility for every confirmed instrument.");
    const kwh = amount(instrument.kwh, "Confirmed electricity", 0.000001);
    const factor = amount(instrument.factor, "Confirmed instrument factor", 0, 1e8);
    if (kwh - supply > 0.000001) throw Error("Confirmed instrument quantities exceed purchased electricity for " + instrument.facility + ".");
    remaining.set(instrument.facility, Math.max(0, supply - kwh));
    return { ...instrument, kwh, factor, kg: kwh * factor };
  });
  const unmatched = Array.from(remaining.values()).reduce((total, kwh) => total + kwh, 0);
  const matched = confirmed.reduce((total, item) => total + item.kwh, 0);
  const residualRate = unmatched
    ? amount(residual, "Unmatched electricity factor", 0, 1e8)
    : null;
  if (unmatched) required(residualSource, "the residual mix or fallback source");
  return { confirmed, pending, matched, unmatched, residualRate,
    total: (confirmed.reduce((kg, item) => kg + item.kg, 0) + unmatched * (residualRate ?? 0)) / 1000 };
}
