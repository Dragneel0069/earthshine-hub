import type { assess, Pack } from "../../../supabase/functions/issue-inventory/core.ts";

export type ClimateFramework = "ifrs-s2" | "esrs-e1";
export const climateFrameworks = {
  "ifrs-s2": {
    name: "IFRS S2",
    source: "https://www.ifrs.org/issued-standards/ifrs-sustainability-standards-navigator/ifrs-s2-climate-related-disclosures/",
  },
  "esrs-e1": {
    name: "ESRS E1",
    source: "https://eur-lex.europa.eu/eli/reg_del/2023/2772/oj",
  },
} as const;

export const climateNarratives = [
  { id: "governance", label: "Governance and oversight", refs: { "ifrs-s2": "Governance", "esrs-e1": "Governance context" } },
  { id: "strategy", label: "Climate risks, opportunities and transition plan", refs: { "ifrs-s2": "Strategy", "esrs-e1": "E1-1" } },
  { id: "risk", label: "Risk and materiality assessment", refs: { "ifrs-s2": "Risk management", "esrs-e1": "Climate impact, risk and opportunity assessment" } },
  { id: "targets", label: "Climate targets, baseline and progress", refs: { "ifrs-s2": "Metrics and targets", "esrs-e1": "E1-4" } },
] as const;

export type ClimateDraft = Record<(typeof climateNarratives)[number]["id"], string>;

type Metric = {
  reference: string;
  label: string;
  value: number | null;
  basis: string;
};

export function climateMetrics(
  framework: ClimateFramework,
  pack: Pack,
  inventory: Pick<ReturnType<typeof assess>, "scopes" | "invalid">,
): Metric[] {
  const [direct, location, valueChain] = inventory.scopes.map((value, index) => {
    const scope = index + 1;
    return pack.rows.some((row) => row.factor.scope === scope) &&
      !inventory.invalid.some((row) => row.factor.scope === scope) &&
      Number.isFinite(value) && value >= 0 ? value : null;
  });
  const profile = pack.profile;
  const marketNumber = Number(profile.market);
  const market = profile.market.trim() && profile.marketNote.trim() &&
    Number.isFinite(marketNumber) && marketNumber >= 0 ? marketNumber : null;
  const refs = framework === "ifrs-s2"
    ? ["29(a)(i)(1)", "29(a)(i)(2), 29(a)(v)", "29(a)(i)(3)"]
    : ["E1-6", "E1-6", "E1-6"];
  const metrics: Metric[] = [
    { reference: refs[0], label: "Gross Scope 1", value: direct, basis: "Direct emissions in the draft inventory." },
    { reference: refs[1], label: "Gross Scope 2, location-based", value: location, basis: "Location-based purchased energy. Review the greenhouse gases covered by each factor." },
    { reference: refs[2], label: "Gross Scope 3, recorded sources", value: valueChain, basis: "Review included categories and document exclusions and data gaps." },
  ];
  if (framework === "esrs-e1") {
    metrics.push(
      { reference: "E1-6", label: "Gross Scope 2, market-based", value: market,
        basis: market === null ? "Enter a market-based amount and supporting basis in reporting setup." : profile.marketNote },
      { reference: "E1-6", label: "Total, location-based", value: direct !== null && location !== null && valueChain !== null ? direct + location + valueChain : null,
        basis: "Scope 1 plus location-based Scope 2 plus recorded Scope 3." },
      { reference: "E1-6", label: "Total, market-based", value: direct !== null && market !== null && valueChain !== null ? direct + market + valueChain : null,
        basis: "Scope 1 plus market-based Scope 2 plus recorded Scope 3." },
    );
  }
  return metrics;
}
