import { billOfMaterials, cbamBudget, climateStress, ecoDesign, lendingTargets, lifeCycle, portfolio, type Line } from "./specialistCalculations.ts";

export type CalculatorField = readonly [id: string, label: string, options?: readonly string[]];
export type Result = readonly [label: string, value: number | string | null];
export type CalculatorDefinition = {
  id: string;
  title: string;
  description: string;
  context?: CalculatorField;
  fields: readonly CalculatorField[];
  calculate: (context: string, rows: Line[]) => Result[];
};
const evidence: CalculatorField = ["source", "Factor, method or evidence reference"];
const currency: CalculatorField = ["currency", "Currency code"];

export const calculators: readonly CalculatorDefinition[] = [
  {
    id: "lifecycle", title: "Lifecycle impact inventory",
    description: "Calculate climate impact, energy demand and water use per functional unit. Use compatible factors within each metric and declare the assessment boundary in the evidence. Blank factors leave the corresponding result incomplete.",
    context: ["output", "Functional units produced"],
    fields: [["stage", "Lifecycle stage", ["Materials", "Transport", "Manufacturing", "Distribution", "Use", "End of life"]],
      ["input", "Activity or material"], ["quantity", "Activity quantity"], ["unit", "Activity unit"],
      ["climate", "kg CO₂e per activity unit"], ["energy", "MJ per activity unit"], ["water", "Litres per activity unit"], evidence],
    calculate: (context, rows) => {
      const result = lifeCycle(context, rows);
      return [["Lifecycle stages recorded", result.stages], ["kg CO₂e per functional unit", result.kg],
        ["MJ per functional unit", result.mj], ["Litres per functional unit", result.litres]];
    },
  },
  {
    id: "manufacturing-bom", title: "Manufacturing bill of materials",
    description: "Roll up factors through nested assemblies. Use one consistent unit for each SKU. Leave the factor blank for components whose own assembly is listed and retain the source for each line.",
    context: ["sku", "Finished product SKU"],
    fields: [["parent", "Parent SKU"], ["component", "Component SKU"], ["quantity", "Units per parent"],
      ["unit", "Component unit"], ["factor", "kg CO₂e per component unit"], evidence],
    calculate: (context, rows) => {
      const result = billOfMaterials(context, rows);
      return [["kg CO₂e per finished product unit", result.kg], ["Assemblies rolled up", result.assemblies]];
    },
  },
  {
    id: "eco-design", title: "Product eco-design comparison",
    description: "Compare a baseline and proposed design at the same output and functional boundary. Use a consistent factor basis and record any assumptions with the inputs.",
    context: ["output", "Comparable functional units produced"],
    fields: [["scenario", "Scenario", ["baseline", "proposed"]], ["input", "Activity or component"], ["quantity", "Quantity"],
      ["unit", "Activity unit"], ["factor", "kg CO₂e per activity unit"], evidence],
    calculate: (context, rows) => {
      const result = ecoDesign(context, rows);
      return [["Baseline kg CO₂e per functional unit", result.baseline], ["Proposed kg CO₂e per functional unit", result.proposed],
        ["Change avoided per functional unit (kg CO₂e)", result.avoided], ["Reduction (%)", result.reduction]];
    },
  },
  {
    id: "portfolio", title: "Portfolio financed emissions",
    description: "Calculate financed emissions for exposures with a documented balance-to-denominator attribution method. Use the same currency for the balance and denominator on a line. Document the applicable PCAF asset-class method and data-quality basis.",
    fields: [["exposureId", "Exposure reference"], ["borrower", "Borrower or holding"], ["method", "Asset class and denominator basis"],
      currency, ["balance", "Outstanding balance"], ["denominator", "Attribution denominator"],
      ["emissions", "Annual borrower or holding emissions (tCO₂e)"], ["quality", "PCAF data quality score (1–5)"], evidence],
    calculate: (_, rows) => {
      const result = portfolio(rows);
      return [["Financed emissions (tCO₂e)", result.financed], ["Exposure-weighted data quality score", result.weightedQuality],
        ...[...result.exposureByCurrency].map(([code, value]) => ["Outstanding exposure (" + code + ")", value] as const)];
    },
  },
  {
    id: "stress-test", title: "Climate stress scenario",
    description: "Estimate the change in credit losses using supplied scenario assumptions for probability of default and loss given default. Use consistent time horizons and currency across the portfolio.",
    fields: [["exposure", "Portfolio segment"], currency, ["balance", "Exposure at default"], ["pd", "Baseline probability of default (%)"],
      ["lgd", "Baseline loss given default (%)"], ["stressPd", "Stressed probability of default (%)"],
      ["stressLgd", "Stressed loss given default (%)"], ["basis", "Scenario assumptions and source"]],
    calculate: (_, rows) => {
      const result = climateStress(rows);
      return [["Baseline expected loss (" + result.currency + ")", result.baseline],
        ["Stressed expected loss (" + result.currency + ")", result.stressed], ["Change in expected loss (" + result.currency + ")", result.change]];
    },
  },
  {
    id: "sustainable-lending", title: "Sustainable lending KPI tracker",
    description: "Compare loan-level sustainability measures against documented targets. Keep unit, review period and contract evidence with each KPI.",
    fields: [["loan", "Loan reference"], ["kpi", "KPI and unit"], ["due", "Target period"], ["direction", "Target direction", ["at-least", "at-most"]],
      ["target", "Target value"], ["actual", "Measured result"], evidence],
    calculate: (_, rows) => {
      const result = lendingTargets(rows);
      return [["Targets met", result.met], ["Targets missed", result.missed], ["Awaiting measurement", result.unmeasured]];
    },
  },
  {
    id: "cbam-budget", title: "CBAM certificate budget",
    description: "Budget from a separately determined payable certificate quantity and a scenario price. Enter any eligible offset based on your regulatory review.",
    fields: [["shipment", "Shipment reference"], currency, ["certificates", "Estimated payable certificates"],
      ["price", "Scenario price per certificate"], ["adjustment", "Budget offset"], ["basis", "Quantity and price basis"]],
    calculate: (_, rows) => {
      const result = cbamBudget(rows);
      return [["Estimated certificate budget (" + result.currency + ")", result.total]];
    },
  },
];
