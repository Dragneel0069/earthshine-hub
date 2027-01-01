import { amount } from "./calculations.ts";

export function planAbsoluteTarget(input: {
  baselineYear: number; targetYear: string; gross: number | null;
  covered: string; reduction: string; observed: { year: number; total: number | null }[];
}) {
  const { baselineYear, gross, observed } = input;
  const targetYear = Number(input.targetYear);
  if (!/^\d{4}$/.test(input.targetYear) || targetYear <= baselineYear || targetYear - baselineYear > 50)
    throw Error("Choose a target FY after the baseline and within 50 years.");
  if (gross === null) throw Error("Record activity for every selected scope in the baseline first.");
  const baseline = amount(input.covered, "Covered baseline emissions", 0.000001);
  if (baseline > gross + Math.max(gross * 1e-10, 1e-8))
    throw Error("Covered baseline emissions exceed the recorded scopes.");
  const reduction = amount(input.reduction, "Absolute reduction (%)", 0.000001, 100);
  const fraction = reduction / 100;
  const coverage = Math.min(100, 100 * baseline / gross);
  const duration = targetYear - baselineYear;
  const target = baseline * (1 - fraction);
  const historical = new Map(observed.map(({ year, total }) => [year, total]));
  const trajectory = Array.from({ length: duration + 1 }, (_, offset) => {
    const year = baselineYear + offset;
    const ceiling = baseline * (1 - fraction * (offset / duration));
    const actual = year === baselineYear ? baseline : coverage >= 99.999999 ? historical.get(year) ?? null : null;
    return { year, ceiling, actual, variance: actual === null ? null : actual - ceiling };
  });
  return { targetYear, baseline, coverage, reduction, target, trajectory };
}

export function compareBenchmark(
  emissions: number | null, output: string, benchmark: string,
) {
  if (emissions === null) throw Error("Record activity for every selected scope before comparing.");
  const denominator = amount(output, "Inventory output", 0.000001);
  const reference = amount(benchmark, "Benchmark intensity");
  const intensity = emissions / denominator;
  const difference = intensity - reference;
  return { denominator, intensity, reference, difference,
    differencePercent: reference ? difference / reference * 100 : null };
}
