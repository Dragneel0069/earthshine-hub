import { resourceDisclosures, resourceErrors, type ResourceInputs } from "./resources.ts";
import { factors, type Factor } from "./library.ts";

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
export const categories = [
  "Purchased goods and services",
  "Capital goods",
  "Fuel and energy-related activities",
  "Upstream transport and distribution",
  "Waste generated in operations",
  "Business travel",
  "Employee commuting",
  "Upstream leased assets",
  "Downstream transport and distribution",
  "Processing of sold products",
  "Use of sold products",
  "End-of-life treatment of sold products",
  "Downstream leased assets",
  "Franchises",
  "Investments",
];
export type Proof = {
  id?: string;
  kind: "primary" | "secondary" | "estimate";
  name?: string;
  hash?: string;
  note: string;
  category?: number;
  partner?: string;
};
export type Entry = {
  id: string;
  updated?: string;
  status?: string;
  date: string;
  end?: string;
  site: string;
  factor: Factor;
  quantity: number;
  kg: number;
  note: string;
  proof?: Proof | null;
};
export type Requirement = {
  site: string;
  label: string;
  scope: number;
  due: number[];
};
export type Profile = {
  legal: string;
  sector: string;
  boundary: string;
  method: string;
  exclusions: string;
  uncertainty: string;
  gwp: string;
  base: string;
  baseNote: string;
  isoPurpose?: string;
  isoUsers?: string;
  isoSignificance?: string;
  revenue: string;
  ppp: string;
  staff: string;
  production: string;
  unit: string;
  market: string;
  marketNote: string;
  reduction: string;
  target: string;
  requirements: Requirement[];
  screening: string[];
  resources?: ResourceInputs;
};
export type Pack = {
  org: string;
  year: number;
  profile: Profile;
  rows: Entry[];
  baseline: number[] | null;
};
export type Version = {
  id: string;
  version: number;
  maker: string;
  submitted: string;
  reviewer?: string;
  issued?: string;
  digest: string;
};
export function blank(year: number): Profile {
  return {
    legal: "",
    sector: "",
    boundary: "",
    method: "Operational control",
    exclusions: "",
    uncertainty: "",
    gwp: "",
    base: year > 2019 ? String(year - 1) : "",
    baseNote: "",
    isoPurpose: "",
    isoUsers: "",
    isoSignificance: "",
    revenue: "",
    ppp: "",
    staff: "",
    production: "",
    unit: "",
    market: "",
    marketNote: "",
    reduction: "",
    target: "",
    requirements: [],
    screening: categories.map(() => ""),
  };
}
export function demoProfile(year: number): Profile {
  return {
    ...blank(year),
    legal: "Verdant Labs",
    sector: "Manufacturing · fictional example",
    boundary:
      "Pune plant and Bengaluru HQ. Illustrative records for the selected sources only.",
    exclusions:
      "No supplier surveys, capital goods, employee commuting or downstream product data. Other sources have not been assessed.",
    uncertainty:
      "Synthetic activity quantities. UK factors may differ materially from local operations.",
    gwp: "Bundled DESNZ 2025 factors as published. Grid factor covers CO2 only.",
    isoPurpose: "Illustrate an organization inventory.",
    isoUsers: "Sample management and reporting team.",
    isoSignificance: "Screen sources by contribution, influence and data quality.",
    baseNote: "Same six source types and sites. Sample volumes are simulated.",
    revenue: "160000000",
    staff: "125",
    production: "24000",
    unit: "units",
    target: "10",
    reduction:
      "Investigate electricity use at Bengaluru HQ, then assess fuel efficiency at Pune. Savings require measurement.",
    marketNote: "No qualifying contractual instruments supplied.",
  };
}
export const fmt = (value: number, dp = 3) =>
  Number.isFinite(value)
    ? value !== 0 && Math.abs(value) < 10 ** -dp
      ? value.toExponential(3)
      : value.toLocaleString("en-IN", { maximumFractionDigits: dp })
    : "—";
export const pct = (v: number, n: number) =>
  n ? fmt((100 * v) / n, 1) + "%" : "—";
export const month = (date: string) => (Number(date.slice(5, 7)) + 8) % 12;
const clean = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
export const key = (x: { site: string; label: string; scope: number }) =>
  JSON.stringify([clean(x.site), x.scope, clean(x.label)]);
export const source = (r: Entry) => ({
  site: r.site.trim(),
  label: r.factor.label,
  scope: r.factor.scope,
});
export const category = (r: Entry) =>
  Number(
    r.proof?.category ||
      (
        {
          freight: 4,
          flight: 6,
          rail: 6,
          car: 6,
          landfill: 5,
          paper: 1,
        } as Record<string, number>
      )[r.factor.key] ||
      0,
  );
export const isProxy = (r: Entry) => /UK DESNZ|proxy/i.test(r.factor.source);
export const sum = (rows: Entry[]) => rows.reduce((t, r) => t + r.kg, 0);
export function requirements(rows: Entry[], listed: Requirement[] = []) {
  const specs = new Map(listed.map((r) => [key(r), r]));
  for (const r of rows)
    if (!specs.has(key(source(r))))
      specs.set(key(source(r)), { ...source(r), due: months.map((_, i) => i) });
  return [...specs.values()];
}
export function assess(pack: Pack) {
  const { profile: p, year, rows } = pack;
  const specs = requirements(rows, p.requirements);
  const buckets = new Map<string, Set<number>>();
  const errors: string[] = [];
  const library = factors(year);
  const unresolved: Entry[] = [],
    invalid: Entry[] = [],
    duplicates: Entry[] = [];
  const seen = new Set<string>();
  const scopes = [1, 2, 3].map(
    (s) => sum(rows.filter((r) => r.factor.scope === s)) / 1000,
  );
  const total = sum(rows) / 1000;
  const groups = new Map<string, number[]>();
  const sources = new Map<string, Factor>();
  for (const r of rows) {
    const f = r.factor,
      k = key(source(r)),
      m = month(r.date);
    if (!buckets.has(k)) buckets.set(k, new Set());
    buckets.get(k)!.add(m);
    const bySite = groups.get(r.site.trim() || "Unassigned") ?? [0, 0, 0];
    bySite[f.scope - 1] += r.kg / 1000;
    groups.set(r.site.trim() || "Unassigned", bySite);
    sources.set(JSON.stringify(f), f);
    const fingerprint = JSON.stringify([
      k,
      r.date,
      r.quantity,
      f.unit,
      r.note,
      r.proof?.note,
      r.proof?.hash,
    ]);
    if (seen.has(fingerprint)) duplicates.push(r);
    seen.add(fingerprint);
    const official = library.find((t) => t.key === f.key);
    if (
      !r.site.trim() ||
      !f.source.trim() ||
      !f.unit.trim() ||
      !f.label.trim() ||
      !Number.isFinite(r.quantity) ||
      r.quantity <= 0 ||
      f.rate == null ||
      !Number.isFinite(f.rate) ||
      f.rate < 0 ||
      !Number.isFinite(r.kg) ||
      Math.abs(r.quantity * f.rate - r.kg) >
        Math.max(1e-9, Math.abs(r.kg) * 1e-10) ||
      (official &&
        (["scope", "rate", "unit", "source", "label"] as const).some(
          (t) => f[t] !== official[t],
        )) ||
      (!official && !/20\d\d/.test(f.source)) ||
      r.date < year + "-04-01" ||
      (r.end || r.date) > year + 1 + "-03-31" ||
      (f.scope === 3 && !(category(r) >= 1 && category(r) <= 15))
    )
      invalid.push(r);
    if (
      !r.proof ||
      (r.proof.kind === "estimate"
        ? r.proof.note.trim().length < 10
        : !r.proof.hash)
    )
      unresolved.push(r);
  }
  const checks = specs.map((spec) => {
    const found = buckets.get(key(spec)) ?? new Set<number>();
    const missing = spec.due.filter((i) => !found.has(i));
    const extra = [...found].filter((i) => !spec.due.includes(i));
    return { ...spec, missing, extra, found: [...found] };
  });
  const expected = checks.reduce((n, c) => n + c.due.length, 0);
  const missing = checks.reduce((n, c) => n + c.missing.length, 0);
  const covered = expected - missing;
  const scope3 = categories.map((label, i) => {
    const list = rows.filter(
      (r) => r.factor.scope === 3 && category(r) === i + 1,
    );
    return {
      label,
      count: list.length,
      total: sum(list) / 1000,
      note: p.screening[i]?.trim() || "",
    };
  });
  if ([p.isoPurpose, p.isoUsers, p.isoSignificance].some(
    (value) => typeof value !== "string" || !value.trim() || value.trim().length > 500,
  )) errors.push("Complete the ISO 14064-1 reporting purpose, intended users and significance criteria.");
  const unscreened = scope3.filter((c) => !c.count && !c.note).length;
  if (!rows.length) errors.push("Add at least one activity.");
  if (
    ![
      p.legal,
      p.sector,
      p.method,
      p.boundary,
      p.exclusions,
      p.uncertainty,
      p.gwp,
      p.marketNote,
      p.reduction,
      p.baseNote,
    ].every((v) => v.trim())
  )
    errors.push(
      "Complete the organization, methods, comparison and action notes.",
    );
  if (
    p.base &&
    (!Number.isInteger(+p.base) || +p.base < 2019 || +p.base >= year)
  )
    errors.push("Choose a valid earlier comparison year.");
  if (
    new Set(p.requirements.map(key)).size !== p.requirements.length ||
    p.requirements.length !== specs.length ||
    checks.some(
      (c) =>
        !c.site.trim() ||
        !c.label.trim() ||
        !c.due.length ||
        new Set(c.due).size !== c.due.length ||
        c.due.some((n) => !Number.isInteger(n) || n < 0 || n > 11) ||
        c.extra.length,
    )
  )
    errors.push(
      "Confirm all facilities, sources and expected months. Include every month with activity.",
    );
  if (missing) errors.push(missing + " expected source-months are missing.");
  if (invalid.length)
    errors.push(
      invalid.length +
        " records need a facility, valid date, documented factor or Scope 3 category.",
    );
  if (duplicates.length)
    errors.push(
      duplicates.length +
        " possible duplicates need review or distinct references.",
    );
  if (unresolved.length)
    errors.push(
      unresolved.length + " records need evidence or a documented estimate.",
    );
  if (unscreened)
    errors.push(
      unscreened +
        " Scope 3 categories need a reason for exclusion or a data gap note.",
    );
  if (
    [p.revenue, p.staff, p.production, p.ppp, p.market, p.target].some(
      (v) => v !== "" && (!Number.isFinite(+v) || +v < 0),
    ) ||
    +p.target > 100 ||
    (+p.production > 0 && !p.unit.trim())
  )
    errors.push("Check denominators, output unit and reduction percentage.");
  errors.push(...resourceErrors(p.resources));
  const documents = rows.filter((r) => !!r.proof?.hash).length;
  const primary = rows.filter(
    (r) => r.proof?.kind === "primary" && r.proof.hash,
  ).length;
  const estimated = rows.filter((r) => r.proof?.kind === "estimate").length;
  const proxy = sum(rows.filter(isProxy)) / 1000;
  return {
    total,
    scopes,
    checks,
    expected,
    missing,
    covered,
    scope3,
    unscreened,
    documents,
    primary,
    estimated,
    proxy,
    unresolved,
    invalid,
    duplicates,
    errors,
    sites: [...groups],
    sources: [...sources.values()],
  };
}

export function disclosures(pack: Pack, a = assess(pack)) {
  const p = pack.profile,
    [s1, s2, s3] = a.scopes.map((value, i) =>
      pack.rows.some((r) => r.factor.scope === i + 1) ? value : null,
    );
  const missing = "No activity records for this scope";
  const market = p.market.trim() === "" ? null : Number(p.market);
  const data: string[][] = [];
  const metric = (
    ref: string,
    label: string,
    n: number | null,
    unit: string,
    notes: string,
  ) =>
    data.push([
      ref,
      label,
      n !== null && Number.isFinite(n) ? String(Number(n.toPrecision(12))) : "",
      unit,
      notes,
    ]);
  metric(
    "BRSR P6 E7 · GRI 305-1",
    "Scope 1",
    s1,
    "tCO2e",
    s1 === null ? missing : "Gross direct emissions",
  );
  metric(
    "BRSR P6 E7 · GRI 305-2",
    "Scope 2 location-based",
    s2,
    "tCO2e",
    s2 === null ? missing : "India grid covers CO2 only",
  );
  metric(
    "GHG Protocol Scope 2",
    "Market-based alternative",
    market,
    "tCO2e",
    p.marketNote || "Not supplied. Excluded from gross total.",
  );
  metric(
    "BRSR P6 L2 · GRI 305-3",
    "Selected Scope 3",
    s3,
    "tCO2e",
    s3 === null ? missing : "See category screening",
  );
  const denominators: [string, number, string][] = [
    ["revenue", +p.revenue, "INR"],
    ["PPP-adjusted revenue", +p.ppp, "international dollar"],
    ["output", +p.production, p.unit || "unit"],
    ["employees", +p.staff, "employee"],
  ];
  for (const [d, n, u] of denominators) {
    for (const [code, boundary, value] of [
      [
        "BRSR P6 E7",
        "Scopes 1 + 2",
        s1 === null || s2 === null ? null : s1 + s2,
      ],
      ["BRSR P6 L2", "Scope 3", s3],
      ["GRI 305-4", "All entered scopes", pack.rows.length ? a.total : null],
    ] as const) {
      metric(
        code,
        boundary + " / " + d,
        n > 0 && value !== null ? value / n : null,
        "tCO2e / " + u,
        value === null
          ? "Missing activity records"
          : n > 0
            ? "Denominator " + String(n)
            : "Denominator missing",
      );
    }
  }
  if (pack.baseline)
    pack.baseline.forEach((v, i) =>
      metric(
        "Comparison",
        "Prior Scope " + (i + 1),
        v,
        "tCO2e",
        "FY " + p.base + " · " + p.baseNote,
      ),
    );
  return [...data, ...resourceDisclosures(p)];
}
