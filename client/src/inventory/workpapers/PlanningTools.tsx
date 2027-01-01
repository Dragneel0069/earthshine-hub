import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { currentYear, fy, precise, summarize, years, type Scope, type Summary } from "../model";
import type { Workspace } from "../useWorkspace";
import { Action } from "../reports/Shared";
import { required } from "./calculations";
import { TextField } from "./fields";
import { compareBenchmark, planAbsoluteTarget } from "./targets";
import { useWorkpaper } from "./useWorkpaper";

const text = z.string().max(1000);
const groups = {
  operations: { label: "Scopes 1 and 2 · location-based", scopes: [1, 2] as Scope[] },
  valueChain: { label: "Scope 3 · value chain", scopes: [3] as Scope[] },
  all: { label: "Scopes 1, 2 and 3 · location-based", scopes: [1, 2, 3] as Scope[] },
};
type Group = keyof typeof groups;
const targetSchema = z.object({
  group: z.enum(["operations", "valueChain"]), horizon: z.enum(["Near-term", "Long-term"]),
  targetYear: text, covered: text, reduction: text, method: text, boundary: text,
});
const benchmarkSchema = z.object({
  group: z.enum(["operations", "valueChain", "all"]), output: text, unit: text, reference: text, source: text,
});
const initialTarget = (year: number): z.infer<typeof targetSchema> => ({
  group: "operations", horizon: "Near-term", targetYear: String(year + 5),
  covered: "", reduction: "", method: "", boundary: "",
});
const initialBenchmark = (): z.infer<typeof benchmarkSchema> => ({
  group: "operations", output: "", unit: "", reference: "", source: "",
});
function scopedTotal(summary: Summary, group: Group) {
  const selection = groups[group].scopes;
  if (selection.some((scope) => !summary.rows.some((row) => row.factor.scope === scope))) return null;
  return selection.reduce((total, scope) => total + summary.byScope[scope - 1] / 1000, 0);
}
function tableCsv(name: string, rows: (number | string)[][]) {
  download(name, Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
}
const value = (number: number | null) => number === null ? "—" : precise(number);

function TargetPlanner({ w, summary }: { w: Workspace; summary: Summary }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "absolute-target", targetSchema, () => initialTarget(w.year));
  const [result, setResult] = useState<ReturnType<typeof planAbsoluteTarget>>();
  const [error, setError] = useState("");
  const gross = scopedTotal(summary, state.group);
  function change(patch: Partial<typeof state>) {
    set({ ...state, ...patch });
    setResult(undefined);
    setError("");
  }
  return (
    <section className="zg-card zg-pad zg-stack rp">
      <h2>Science-based target planning</h2>
      <p>Draft an absolute reduction target from the working inventory for {fy(w.year)}. Enter the reduction and coverage from your chosen pathway and applicable SBTi criteria. Review the linear planning trajectory before seeking validation.</p>
      <p><a className="zg-link" href="https://sciencebasedtargets.org/standards-and-guidance" target="_blank" rel="noreferrer">SBTi standards and guidance</a></p>
      <fieldset disabled={!canEdit} className="zg-stack">
        <div className="rp-grid">
          <label className="zg-label">Target inventory scopes
            <select value={state.group} onChange={(e) => change({ group: e.target.value === "valueChain" ? "valueChain" : "operations" })}>
              <option value="operations">{groups.operations.label}</option>
              <option value="valueChain">{groups.valueChain.label}</option>
            </select>
          </label>
          <label className="zg-label">Target horizon
            <select value={state.horizon} onChange={(e) => change({ horizon: e.target.value === "Long-term" ? "Long-term" : "Near-term" })}>
              <option>Near-term</option><option>Long-term</option>
            </select>
          </label>
          <TextField label="Target FY start year" value={state.targetYear} update={(targetYear) => change({ targetYear })} />
          <TextField label="Covered baseline emissions (tCO₂e)" type="number" value={state.covered} update={(covered) => change({ covered })} />
          <TextField label="Absolute reduction (%)" type="number" value={state.reduction} update={(reduction) => change({ reduction })} />
          <TextField label="SBTi standard, version and pathway reference" value={state.method} update={(method) => change({ method })} />
        </div>
        <TextField label="Target boundary, exclusions and restatement policy" multiline maxLength={1000}
          value={state.boundary} update={(boundary) => change({ boundary })} />
        <div><button className="zg-btn" onClick={() => save()}>Save target draft</button></div>
      </fieldset>
      <p>Recorded emissions across the selected scopes: {gross === null ? "scope data missing" : value(gross) + " tCO₂e"}.</p>
      <div><button className="zg-btn primary" onClick={() => {
        setError("");
        setResult(undefined);
        try {
          required(state.method, "the applicable standard, version and pathway reference");
          required(state.boundary, "a target boundary and restatement basis");
          setResult(planAbsoluteTarget({ ...state, baselineYear: w.year, gross,
            observed: years().filter((year) => year > w.year && year < currentYear()).map((year) =>
              ({ year, total: scopedTotal(summarize(w.rows, year), state.group) })),
          }));
        } catch (e) {
          setError(e instanceof Error ? e.message : "Check target values.");
        }
      }}>Calculate target pathway</button></div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <p role="status">{value(result.target)} tCO₂e target ceiling in {fy(result.targetYear)} · {value(result.coverage)}% of recorded baseline covered.</p>
          <p>Later inventory totals appear only for closed financial years and full-scope targets. Confirm that the later inventory uses a comparable boundary and factor basis before interpreting a variance.</p>
          <div className="zg-scroll" style={{ maxHeight: 340 }}>
            <table>
              <caption>Annual absolute target pathway</caption>
              <thead><tr><th>FY</th><th>Linear ceiling tCO₂e</th><th>Recorded tCO₂e</th><th>Variance tCO₂e</th></tr></thead>
              <tbody>{result.trajectory.map((row) =>
                <tr key={row.year}><td>{fy(row.year)}</td><td>{value(row.ceiling)}</td><td>{value(row.actual)}</td><td>{value(row.variance)}</td></tr>,
              )}</tbody>
            </table>
          </div>
          <div><Action run={async () => {
            await w.verifyExport();
            tableCsv("ZeroGraph-absolute-target-draft.csv", [
              ["Status", "Horizon", "Scopes", "Base FY", "Covered base tCO2e", "Coverage %", "Reduction %",
                "Target FY", "Standard and pathway", "Boundary and policy", "FY", "Ceiling tCO2e", "Recorded tCO2e", "Variance tCO2e"],
              ...result.trajectory.map((row) => ["Planning draft", state.horizon, groups[state.group].label, fy(w.year),
                result.baseline, result.coverage, result.reduction, fy(result.targetYear), state.method, state.boundary,
                fy(row.year), row.ceiling, row.actual ?? "", row.variance ?? ""]),
            ]);
          }}>Download target pathway CSV</Action></div>
        </>
      )}
    </section>
  );
}

function IndustryBenchmark({ w, summary }: { w: Workspace; summary: Summary }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "industry-benchmark", benchmarkSchema, initialBenchmark);
  const [confirmed, confirm] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof compareBenchmark>>();
  const [error, setError] = useState("");
  function change(patch: Partial<typeof state>) {
    set({ ...state, ...patch });
    confirm(false);
    setResult(undefined);
    setError("");
  }
  const gross = scopedTotal(summary, state.group);
  return (
    <section className="zg-card zg-pad zg-stack rp">
      <h2>Industry intensity benchmark</h2>
      <p>Compare your inventory intensity with a published industry or peer value for {fy(w.year)}. Supply the reference value in tCO₂e per matching physical output unit.</p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        <div className="rp-grid">
          <label className="zg-label">Benchmark inventory scopes
            <select value={state.group} onChange={(e) => change({ group: e.target.value as Group })}>
              {Object.entries(groups).map(([key, group]) => <option key={key} value={key}>{group.label}</option>)}
            </select>
          </label>
          <TextField label="Total physical output" type="number" value={state.output} update={(output) => change({ output })} />
          <TextField label="Physical output unit" value={state.unit} update={(unit) => change({ unit })} />
          <TextField label="Reference intensity (tCO₂e per output unit)" type="number"
            value={state.reference} update={(reference) => change({ reference })} />
          <TextField label="Benchmark source, year and boundary" multiline maxLength={1000}
            value={state.source} update={(source) => change({ source })} />
        </div>
        <div><button className="zg-btn" onClick={() => save()}>Save benchmark draft</button></div>
      </fieldset>
      <label>
        <input type="checkbox" checked={confirmed} onChange={(e) => { confirm(e.target.checked); setResult(undefined); }} />
        {" "}I checked the scope, period, boundary, methodology and output unit against the reference.
      </label>
      <div><button className="zg-btn primary" disabled={!confirmed} onClick={() => {
        setError("");
        setResult(undefined);
        try {
          required(state.unit, "the physical unit used by both values");
          required(state.source, "the benchmark reference and its basis");
          setResult(compareBenchmark(gross, state.output, state.reference));
        } catch (e) {
          setError(e instanceof Error ? e.message : "Check the benchmark.");
        }
      }}>Compare intensity benchmark</button></div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <div role="status">
            <p>Inventory {value(result.intensity)} tCO₂e / {state.unit} · Reference {value(result.reference)} tCO₂e / {state.unit}.</p>
            <p>Difference {value(result.difference)} tCO₂e / {state.unit}
              {result.differencePercent === null ? "" : " (" + value(result.differencePercent) + "% relative to reference)"}.</p>
          </div>
          <div><Action run={async () => {
            await w.verifyExport();
            tableCsv("ZeroGraph-industry-benchmark.csv", [
              ["FY", "Scopes", "Inventory tCO2e", "Output", "Unit", "Inventory tCO2e per unit",
                "Reference tCO2e per unit", "Difference", "Difference %", "Reference and basis"],
              [fy(w.year), groups[state.group].label, gross ?? "", result.denominator, state.unit,
                result.intensity, result.reference, result.difference, result.differencePercent ?? "", state.source],
            ]);
          }}>Download benchmark comparison</Action></div>
        </>
      )}
    </section>
  );
}

export function PlanningTools({ w, summary }: { w: Workspace; summary: Summary }) {
  return <div className="zg-stack">
    <TargetPlanner w={w} summary={summary} />
    <IndustryBenchmark w={w} summary={summary} />
  </div>;
}
