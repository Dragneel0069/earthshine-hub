import { useState } from "react";
import Papa from "papaparse";
import { download } from "../csv";
import { Action } from "./Shared";
import { compareFilingValue, draftFiling, readFiling, type FilingContext, type FilingFact } from "./xbrl";

type CheckedFact = {
  reference: string;
  indicator: string;
  expected: string;
  expectedUnit: string;
  fact: FilingFact;
  context: string;
  entity: string;
  result: string;
};

export function FilingCheck({
  year,
  rows,
  verifyExport,
}: {
  year: number;
  rows: string[][];
  verifyExport: () => Promise<void>;
}) {
  const [original, setOriginal] = useState("");
  const [contexts, setContexts] = useState<FilingContext[]>([]);
  const [contextId, setContextId] = useState("");
  const [metricId, setMetricId] = useState("");
  const [factId, setFactId] = useState("");
  const [search, setSearch] = useState("");
  const [confirmed, confirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [checked, setChecked] = useState<CheckedFact[]>([]);
  const metrics = rows.filter(([ref, , value]) => ref.startsWith("BRSR ") && value !== "");
  const context = contexts.find((item) => item.id === contextId);
  const metric = metricId === "" ? undefined : metrics[Number(metricId)];
  const fact = factId === "" ? undefined : context?.facts[Number(factId)];
  const matches = context?.facts.flatMap((entry, index) =>
    entry.concept.toLowerCase().includes(search.trim().toLowerCase()) ? [{ entry, index }] : [],
  );
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>BRSR filing check</h2>
      <p>Compare selected disclosure values with an existing standalone XBRL instance. The file stays in this browser. Choose an entity and context for April {year} through March {year + 1}, then match the XBRL concepts and units from your filing taxonomy.</p>
      <label className="zg-label">
        XBRL instance file
        <input type="file" accept=".xbrl,.xml" disabled={busy} onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          setBusy(true);
          setOriginal("");
          setContexts([]);
          setChecked([]);
          setContextId("");
          setMetricId("");
          setSearch("");
          setFactId("");
          confirm(false);
          setMessage("");
          try {
            if (file.size > 4 * 1024 * 1024) throw Error("Choose an XBRL or XML file up to 4 MiB.");
            const xml = await file.text();
            const parsed = readFiling(xml, year);
            setOriginal(xml);
            setContexts(parsed);
            setMessage(parsed.length
              ? "Found " + parsed.length + " annual contexts with numeric facts."
              : "No numeric facts in annual contexts without dimensions for this financial year.");
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "Could not read the filing.");
          } finally {
            setBusy(false);
          }
        }} />
      </label>
      {message && <p role="status">{message}</p>}
      {!!contexts.length && (
        <>
          {!metrics.length && <p>Complete the BRSR figures in reporting setup to compare them.</p>}
          <div className="rp-grid">
            <label className="zg-label">
              Filing entity and context
              <select value={contextId} onChange={(event) => {
                setContextId(event.target.value);
                setFactId("");
                setSearch("");
                confirm(false);
              }}>
                <option value="">Choose a context</option>
                {contexts.map(({ id, entity }) => <option key={id} value={id}>{entity} · {id}</option>)}
              </select>
            </label>
            <label className="zg-label">
              ZeroGraph disclosure
              <select value={metricId} onChange={(event) => {
                setMetricId(event.target.value);
                confirm(false);
              }}>
                <option value="">Choose a disclosure</option>
                {metrics.map(([ref, name, , unit], index) =>
                  <option key={index} value={index}>{name} ({unit}) · {ref}</option>,
                )}
              </select>
            </label>
            <label className="zg-label">
              Filter by concept name
              <input value={search} disabled={!context} onChange={(event) => {
                setSearch(event.target.value);
                setFactId("");
                confirm(false);
              }} />
            </label>
            <label className="zg-label">
              XBRL concept and unit
              <select value={factId} disabled={!context} onChange={(event) => {
                setFactId(event.target.value);
                confirm(false);
              }}>
                <option value="">{matches?.length === 0 ? "No matching concepts" : "Choose a fact"}</option>
                {matches?.map(({ entry, index }) =>
                  <option key={index} value={index} disabled={entry.repeated}>
                    {entry.concept} · {entry.unit}{entry.repeated ? " · repeated fact" : ""}
                  </option>,
                )}
              </select>
            </label>
          </div>
          {fact && metric && (
            <>
              <p><strong>ZeroGraph</strong> {metric[2]} {metric[3]} <strong>Filing</strong> {fact.value} {fact.unit}</p>
              <p>Concept namespace {fact.namespace}</p>
              <label>
                <input type="checkbox" checked={confirmed} onChange={(event) => confirm(event.target.checked)} />
                {" "}I checked that the entity, reporting boundary, indicator and units match.
              </label>
            </>
          )}
          <div>
            <button type="button" className="zg-btn primary" disabled={!confirmed || !context || !fact || !metric}
              onClick={() => {
                if (!context || !fact || !metric || !confirmed || fact.repeated) return;
                const [reference, indicator, expected, expectedUnit] = metric;
                const check = {
                  reference, indicator, expected, expectedUnit, fact,
                  entity: context.entity, context: context.id, result: compareFilingValue(expected, fact),
                };
                setChecked((existing) => [
                  ...existing.filter((previous) => previous.reference !== reference || previous.indicator !== indicator),
                  check,
                ]);
                confirm(false);
              }}>
              Compare values
            </button>
          </div>
        </>
      )}
      {!!checked.length && (
        <>
          <div className="zg-scroll">
            <table>
              <caption>Reviewed values for FY {year}–{year + 1}</caption>
              <thead><tr><th>Disclosure</th><th>ZeroGraph</th><th>Filing fact</th><th>Result</th></tr></thead>
              <tbody>
                {checked.map((check) => (
                  <tr key={check.reference + check.indicator}>
                    <td>{check.indicator}<br />{check.reference}</td>
                    <td>{check.expected} {check.expectedUnit}</td>
                    <td>{check.fact.value} {check.fact.unit}<br />{check.fact.concept} · {check.context}</td>
                    <td>{check.result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <Action run={async () => {
              await verifyExport();
              download("ZeroGraph-FY" + year + "-filing-check.csv", Papa.unparse([
                ["FY start", "Reference", "Indicator", "ZeroGraph value", "ZeroGraph unit", "Entity identifier",
                  "Context", "Namespace", "Concept", "Filing value", "Filing unit", "Declared decimals", "Result"],
                ...checked.map((c) => [year, c.reference, c.indicator, c.expected, c.expectedUnit, c.entity,
                  c.context, c.fact.namespace, c.fact.concept, c.fact.value, c.fact.unit, c.fact.decimals, c.result]),
              ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
            }}>Download filing check CSV</Action>
            <Action run={async () => {
              await verifyExport();
              const xml = draftFiling(original, year, checked);
              const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
              const link = document.createElement("a");
              link.href = url;
              link.download = "ZeroGraph-FY" + year + "-updated-draft.xbrl";
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 2000);
            }}>Download updated XBRL draft</Action>
          </div>
        </>
      )}
      <p>Supported checks cover numeric facts in annual, non-dimensional contexts. Differences strictly below half of the XBRL reporting unit are shown as within declared rounding. The updated draft preserves the uploaded taxonomy, contexts, units and declared precision. Review the values and use the exchange’s filing validator before submission.</p>
    </section>
  );
}
