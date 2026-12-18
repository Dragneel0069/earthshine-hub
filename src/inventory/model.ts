import { z } from "zod";

export const scopes = [1, 2, 3] as const;
export type Scope = (typeof scopes)[number];
export const scopeNames = [
  "Direct emissions",
  "Purchased energy",
  "Value chain",
];
export const months = [
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
  "Jan",
  "Feb",
  "Mar",
];
export const fy = (year: number) => `FY ${year}–${String(year + 1).slice(-2)}`;
export const yearOf = (date: string) =>
  Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0);
export const monthOf = (date: string) => (Number(date.slice(5, 7)) + 8) % 12;
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export const currentYear = () => yearOf(today());
export const defaultDate = (year: number) =>
  year === currentYear() ? today() : `${year + 1}-03-31`;
export const years = () =>
  Array.from({ length: currentYear() - 2018 }, (_, i) => currentYear() - i);
export const dateLabel = (date: string) =>
  new Date(date + "T00:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const format = (n: number, digits = 1) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
export const precise = (n: number) =>
  n > 0 && n < 0.000001
    ? n.toExponential(3)
    : n.toLocaleString("en-US", { maximumFractionDigits: 6 });
export const tonnes = (kg: number) =>
  kg > 0 && kg < 10000 ? precise(kg / 1000) : format(kg / 1000);
export const ceaUrl =
  "https://cea.nic.in/api/cdm-report-version/view-pdf/en/82";
export const desnzUrl =
  "https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025";
export const isDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;

const factorSchema = z.object({
  key: z.string(),
  label: z.string().min(1),
  scope: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  category: z.string(),
  unit: z.string().min(1),
  rate: z.number().finite().nonnegative().nullable(),
  source: z.string(),
});
export type Factor = z.infer<typeof factorSchema>;
const dateSchema = z.string().refine(isDate);
export const itemSchema = z.object({
  id: z.string().min(1),
  date: dateSchema,
  end: dateSchema.optional(),
  site: z.string(),
  note: z.string(),
  factor: factorSchema,
  quantity: z.number().finite().nonnegative(),
  kg: z.number().finite().nonnegative(),
  status: z.enum(["draft", "pending_review", "locked", "approved", "rejected"]),
  updated: z.string().optional(),
});
export type Item = z.infer<typeof itemSchema>;

// CEA v22 Annexure I. t CO2/MWh is numerically equivalent to kg CO2/kWh.
const grid: Record<number, number> = {
  2019: 0.713,
  2020: 0.703,
  2021: 0.715,
  2022: 0.716,
  2023: 0.727,
  2024: 0.71,
  2025: 0.675,
};
export function factors(year: number): Factor[] {
  const vintage = Math.min(2025, year);
  const uk = (
    key: string,
    label: string,
    scope: Scope,
    category: string,
    unit: string,
    rate: number,
    row: string,
  ): Factor => ({
    key,
    label,
    scope,
    category,
    unit,
    rate,
    source: "UK DESNZ 2025 · " + row,
  });
  return [
    {
      key: "grid",
      label: "Grid electricity",
      scope: 2,
      category: "Electricity",
      unit: "kWh",
      rate: grid[vintage] ?? null,
      source: `CEA India v22 · ${fy(vintage)} · CO₂ only${year !== vintage ? " (proxy)" : ""}`,
    },
    uk(
      "diesel",
      "Diesel (mineral)",
      1,
      "Fuel combustion",
      "L",
      2.66155,
      "1_101_1012_8_1",
    ),
    uk(
      "petrol",
      "Petrol (mineral)",
      1,
      "Fuel combustion",
      "L",
      2.33984,
      "1_101_1018_8_1",
    ),
    uk(
      "gas",
      "Natural gas",
      1,
      "Fuel combustion",
      "m³",
      2.06672,
      "1_100_1004_1_1",
    ),
    uk("lpg", "LPG", 1, "Fuel combustion", "kg", 2.93936095, "1_100_1003_15_1"),
    uk(
      "r410a",
      "R410A leakage",
      1,
      "Refrigerants",
      "kg",
      1924,
      "3_201_2158_3_1",
    ),
    uk(
      "flight",
      "International flight (non-UK, economy, no RF)",
      3,
      "Business travel",
      "passenger-km",
      0.06449,
      "21_316_3181_11_1",
    ),
    uk(
      "rail",
      "Rail travel (UK average)",
      3,
      "Business travel",
      "passenger-km",
      0.03546,
      "25_315_3147_11_1",
    ),
    uk(
      "car",
      "Business travel by car (average)",
      3,
      "Business travel",
      "vehicle-km",
      0.16725,
      "25_301_3074_4_1",
    ),
    uk(
      "freight",
      "Road freight (average diesel HGV)",
      3,
      "Freight",
      "tonne-km",
      0.10163,
      "27_304_3140_14_1",
    ),
    uk(
      "landfill",
      "Commercial waste to landfill",
      3,
      "Waste",
      "kg",
      0.5205327,
      "20_507_5313_15_1",
    ),
    uk(
      "paper",
      "Virgin paper purchases",
      3,
      "Purchased goods",
      "kg",
      1.3450779,
      "19_506_5164_15_1",
    ),
  ];
}

export function calculate(quantity: number, rate: number | null) {
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e12)
    throw Error("Enter a positive quantity up to 1 trillion.");
  if (rate == null || !Number.isFinite(rate) || rate < 0 || rate > 1e8)
    throw Error("Check the emission factor.");
  const kg = quantity * rate;
  if ((rate > 0 && kg < 1e-9) || kg > 1e13)
    throw Error("Check the quantity and unit scale.");
  return Number(kg.toPrecision(15));
}
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // Allow local testing over plain HTTP on a LAN address.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (b, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + b.toString(16).padStart(2, "0"),
  ).join("");
}
export function makeItem(
  factor: Factor,
  quantity: number,
  date: string,
  site: string,
  note: string,
): Item {
  if (!isDate(date) || date > today() || yearOf(date) < 2019)
    throw Error(
      "Enter a valid past or current activity date from April 2019 onwards.",
    );
  if (!factor.source.trim() || !factor.unit.trim() || !factor.label.trim())
    throw Error("Enter the source, unit and activity name.");
  return itemSchema.parse({
    id: newId(),
    factor,
    quantity,
    date,
    site: site.trim(),
    note: note.trim(),
    kg: calculate(quantity, factor.rate),
    status: "draft",
  });
}
export const sum = (items: Item[]) => items.reduce((n, row) => n + row.kg, 0);
export function summarize(items: Item[], year: number) {
  const rows = items
    .filter((item) => yearOf(item.date) === year && item.status !== "rejected")
    .sort((a, b) => b.date.localeCompare(a.date));
  const monthly = months.map((label, i) => {
    const group = rows.filter((row) => monthOf(row.date) === i);
    return {
      label,
      values: scopes.map((scope) =>
        sum(group.filter((row) => row.factor.scope === scope)),
      ),
      count: group.length,
    };
  });
  const byScope = scopes.map((s) =>
    sum(rows.filter((row) => row.factor.scope === s)),
  );
  const groups = new Map<string, number>();
  for (const row of rows)
    groups.set(
      row.factor.category,
      (groups.get(row.factor.category) ?? 0) + row.kg,
    );
  const categories = Array.from(groups, ([label, kg]) => ({ label, kg })).sort(
    (a, b) => b.kg - a.kg,
  );
  return {
    year,
    rows,
    total: sum(rows),
    byScope,
    monthly,
    categories,
    coverage: monthly.filter((m) => m.count).length,
  };
}
export type Summary = ReturnType<typeof summarize>;
export function change(current: Summary, previous: Summary) {
  if (!previous.total || current.coverage !== 12 || previous.coverage !== 12)
    return null;
  return (current.total / previous.total - 1) * 100;
}
