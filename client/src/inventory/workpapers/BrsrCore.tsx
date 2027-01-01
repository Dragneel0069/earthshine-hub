import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { fy } from "../model";
import type { Workspace } from "../useWorkspace";
import { Action } from "../reports/Shared";
import { amount, required } from "./calculations";
import { TextField } from "./fields";
import { useWorkpaper } from "./useWorkpaper";

type Metric = { key: string; label: string; unit: "%" | "count" | "days" };
const groups: { attribute: number; name: string; metrics: Metric[] }[] = [
  { attribute: 5, name: "Employee wellbeing and safety", metrics: [
    { key: "wellbeing", label: "Spending on wellbeing as a share of revenue", unit: "%" },
    { key: "fatalities", label: "Fatalities among employees and workers", unit: "count" },
    { key: "injury", label: "Recordable work-related injuries", unit: "count" },
  ] },
  { attribute: 6, name: "Gender diversity", metrics: [
    { key: "wages", label: "Gross wages paid to women as a share of total wages", unit: "%" },
    { key: "posh", label: "Sexual harassment complaints reported", unit: "count" },
    { key: "poshUpheld", label: "Sexual harassment complaints upheld", unit: "count" },
  ] },
  { attribute: 7, name: "Inclusive development", metrics: [
    { key: "msme", label: "Purchases directly from MSMEs or small producers", unit: "%" },
    { key: "india", label: "Purchases sourced directly within India", unit: "%" },
    { key: "smallTownWages", label: "Share of wages paid to people employed in smaller towns", unit: "%" },
  ] },
  { attribute: 8, name: "Customers and suppliers", metrics: [
    { key: "breaches", label: "Incidents involving customer data as a share of data breaches or cyber events", unit: "%" },
    { key: "payables", label: "Accounts payable days", unit: "days" },
  ] },
  { attribute: 9, name: "Openness of business", metrics: [
    { key: "tradePurchases", label: "Purchases from trading houses as a share of total purchases", unit: "%" },
    { key: "dealerSales", label: "Sales to dealers or distributors as a share of total sales", unit: "%" },
    { key: "relatedPurchases", label: "Related-party share of purchases", unit: "%" },
    { key: "relatedSales", label: "Related-party share of sales", unit: "%" },
    { key: "relatedLoans", label: "Related-party share of loans and advances", unit: "%" },
    { key: "relatedInvestments", label: "Related-party share of investments", unit: "%" },
  ] },
];
const schema = z.record(z.string(), z.object({ current: z.string().max(20), prior: z.string().max(20), source: z.string().max(500) }));
type Values = z.infer<typeof schema>;
const blank = { current: "", prior: "", source: "" };
const source = "https://www.sebi.gov.in/sebi_data/commondocs/jul-2023/Annexure_I-Format-of-BRSR-Core_p.pdf";

function fieldValue(value: string, metric: Metric) {
  if (!value.trim()) return "";
  const number = amount(value, metric.label, 0, metric.unit === "%" ? 100 : 1e12);
  if (metric.unit === "count" && !Number.isInteger(number)) throw Error(metric.label + " requires a whole number.");
  return number;
}

export function BrsrCore({ w }: { w: Workspace }) {
  const { state, set, save, canEdit } = useWorkpaper<Values>(w, "brsr-core-register", schema, () => ({}));
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>BRSR Core additional indicators</h2>
      <p>Record selected employee, procurement and governance figures for {fy(w.year)} and the prior year. Include a source and calculation basis for each reported value. Use aggregate counts and percentages in this browser draft.</p>
      <p><a className="zg-link" target="_blank" rel="noreferrer" href={source}>SEBI BRSR Core format</a></p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        {groups.map(({ attribute, name, metrics }) => (
          <details key={attribute} className="rp-item zg-stack">
            <summary>{name}</summary>
            {metrics.map((metric) => {
              const record = state[metric.key] || blank;
              const change = (patch: Partial<typeof record>) => set({ ...state, [metric.key]: { ...record, ...patch } });
              return (
                <fieldset key={metric.key} className="rp-item zg-stack">
                  <legend>{metric.label} ({metric.unit})</legend>
                  <div className="rp-grid">
                    <TextField label={"Current year " + metric.label.toLowerCase()} type="number"
                      value={record.current} update={(current) => change({ current })} />
                    <TextField label={"Prior year " + metric.label.toLowerCase()} type="number"
                      value={record.prior} update={(prior) => change({ prior })} />
                  </div>
                  <TextField label={"Source for " + metric.label.toLowerCase()} multiline maxLength={500}
                    value={record.source} update={(value) => change({ source: value })} />
                </fieldset>
              );
            })}
          </details>
        ))}
        <div><button className="zg-btn" onClick={() => save()}>Save BRSR Core draft</button></div>
      </fieldset>
      <div><Action disabled={!Object.values(state).some((item) => item.current.trim() || item.prior.trim())}
        run={async () => {
          await w.verifyExport();
          const rows = groups.flatMap(({ attribute, name, metrics }) => metrics.map((metric) => {
            const record = state[metric.key] || blank;
            const current = fieldValue(record.current, metric);
            const prior = fieldValue(record.prior, metric);
            if (current !== "" || prior !== "") required(record.source, "the source for " + metric.label.toLowerCase());
            return [attribute, name, metric.label, metric.unit, current, prior, record.source];
          }));
          download("ZeroGraph-BRSR-Core-additional.csv", Papa.unparse([
            ["Attribute", "Group", "Indicator", "Unit", fy(w.year), fy(w.year - 1), "Basis"], ...rows,
          ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
        }}>Download additional BRSR indicators</Action></div>
      <p>Check the current industry standards and exchange template for the applicable definitions, calculations and remaining disclosures.</p>
    </section>
  );
}
