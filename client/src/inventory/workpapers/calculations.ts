const decimal = /^(?:\d+(?:\.\d*)?|\.\d+)$/;

export function amount(value: string, label: string, min = 0, max = 1e12) {
  const input = value.trim();
  const number = Number(input);
  if (!decimal.test(input) || !Number.isFinite(number) || number < min || number > max)
    throw Error(label + " must be a number from " + min + " to " + max + ".");
  return number;
}

export function required(value: string, label: string) {
  if (!value.trim()) throw Error("Enter " + label + ".");
  return value.trim();
}

export function optionalAmount(value: string, label: string) {
  return value.trim() ? amount(value, label) : null;
}

export type FootprintInput = {
  stage: string;
  label: string;
  quantity: string;
  unit: string;
  factor: string;
  share: string;
  source: string;
};
export function footprint(operatingOutput: string, inputs: FootprintInput[]) {
  const output = amount(operatingOutput, "Usable batch output", 0.000001);
  if (!inputs.length) throw Error("Add at least one footprint input.");
  const lines = inputs.map((row, index) => {
    const line = "Input " + (index + 1);
    required(row.stage, "a stage for " + line);
    required(row.label, "an activity for " + line);
    required(row.unit, "a physical unit for " + line);
    required(row.source, "a source and factor year for " + line);
    const quantity = amount(row.quantity, line + " quantity", 0.000001);
    const factor = amount(row.factor, line + " factor", 0, 1e8);
    const share = amount(row.share, line + " allocation", 0.000001, 100);
    return { ...row, quantity, factor, share, kg: quantity * factor * (share / 100) };
  });
  const total = lines.reduce((sum, row) => sum + row.kg, 0);
  return { output, lines, total, intensity: total / output };
}

export function embeddedEmissions(input: {
  mass: string;
  direct: string;
  indirect: string;
  includeIndirect: boolean;
}) {
  const mass = amount(input.mass, "Net shipment mass in tonnes", 0.000001);
  const direct = amount(input.direct, "Direct intensity");
  const indirect = input.includeIndirect ? amount(input.indirect, "Indirect intensity") : null;
  return { mass, direct, indirect, directTotal: mass * direct,
    indirectTotal: indirect === null ? null : mass * indirect, total: mass * (direct + (indirect ?? 0)) };
}

export type ReductionProject = {
  start: string;
  investment: string;
  annualCost: string;
  annualSavings: string;
  tonnes: string;
};
export function projectEconomics(project: ReductionProject) {
  const investment = amount(project.investment, "Upfront investment");
  const annualCost = amount(project.annualCost, "Annual operating cost");
  const annualSavings = amount(project.annualSavings, "Annual gross savings");
  const tonnes = amount(project.tonnes, "Annual emissions avoided");
  const net = annualSavings - annualCost;
  return { net, tonnes, payback: net > 0 ? investment / net : null,
    roi: investment > 0 ? ((net - investment) / investment) * 100 : null };
}

export function roadmap(
  baselineYear: number,
  baseline: number | null,
  projects: { start: number; tonnes: number; net: number }[],
  years: number,
) {
  return Array.from({ length: years }, (_, index) => {
    const year = baselineYear + index + 1;
    const active = projects.filter((project) => project.start <= year);
    const avoided = active.reduce((sum, project) => sum + project.tonnes, 0);
    const net = active.reduce((sum, project) => sum + project.net, 0);
    const exceedsBaseline = baseline !== null && avoided > baseline;
    return { year, avoided, net, exceedsBaseline,
      projected: baseline === null || exceedsBaseline ? null : baseline - avoided };
  });
}
