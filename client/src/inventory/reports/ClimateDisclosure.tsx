import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { precise } from "../model";
import type { Workspace } from "../useWorkspace";
import { useWorkpaper } from "../workpapers/useWorkpaper";
import {
  climateFrameworks, climateMetrics, climateNarratives,
  type ClimateDraft, type ClimateFramework,
} from "./climateDisclosure";
import type { assess, Pack } from "./api";
import { Action } from "./Shared";

const narrativeSchema = z.object({
  governance: z.string().max(2000),
  strategy: z.string().max(2000),
  risk: z.string().max(2000),
  targets: z.string().max(2000),
});

function FrameworkDraft({ w, pack, inventory, framework }: {
  w: Workspace;
  pack: Pack;
  inventory: ReturnType<typeof assess>;
  framework: ClimateFramework;
}) {
  const { state, set, save, canEdit } = useWorkpaper<ClimateDraft>(
    w, "climate-disclosure-" + framework, narrativeSchema,
    () => ({ governance: "", strategy: "", risk: "", targets: "" }),
  );
  const metrics = climateMetrics(framework, pack, inventory);
  const format = climateFrameworks[framework];

  return (
    <>
      <p>
        Review the mapped figures and add evidence references to the narrative sections.
        Figures reflect the draft inventory. A blank value needs review before disclosure.
      </p>
      <div className="zg-scroll">
        <table>
          <caption>{format.name} greenhouse gas metrics</caption>
          <thead><tr><th>Reference</th><th>Metric</th><th>Draft tCO₂e</th><th>Basis</th></tr></thead>
          <tbody>{metrics.map((metric) => (
            <tr key={metric.label}>
              <td>{metric.reference}</td><td>{metric.label}</td>
              <td>{metric.value === null ? "Review needed" : precise(metric.value)}</td><td>{metric.basis}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <fieldset className="rp-grid" disabled={!canEdit}>
        {climateNarratives.map(({ id, label }) => (
          <label key={id} className="zg-label">
            {label}
            <textarea rows={3} maxLength={2000} value={state[id]}
              onChange={(event) => set({ ...state, [id]: event.target.value })} />
          </label>
        ))}
      </fieldset>
      <div className="rp-row">
        {canEdit && <button className="zg-btn" onClick={() => save()}>Save climate draft</button>}
        <Action run={async () => {
          await w.verifyExport();
          const context = [pack.profile.legal || pack.org, pack.year, format.name, "Draft"];
          download("ZeroGraph-" + framework + "-FY" + pack.year + ".csv", Papa.unparse([
            ["Entity", "FY start", "Framework", "Status", "Reference", "Item", "Value", "Unit", "Basis"],
            ...metrics.map(({ reference, label, value, basis }) => [...context, reference, label, value ?? "", "tCO2e", basis]),
            ...climateNarratives.map(({ id, label, refs }) => [...context, refs[framework], label, state[id], "", "User narrative"]),
          ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
        }}>Download climate disclosure CSV</Action>
        <a className="zg-link" href={format.source} target="_blank" rel="noreferrer">Read {format.name}</a>
      </div>
    </>
  );
}

export function ClimateDisclosure(props: { w: Workspace; pack: Pack; inventory: ReturnType<typeof assess> }) {
  const [framework, setFramework] = useState<ClimateFramework>("ifrs-s2");
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Climate disclosure preparation</h2>
      <label className="zg-label">
        Climate disclosure framework
        <select value={framework} onChange={(event) => setFramework(event.target.value === "esrs-e1" ? "esrs-e1" : "ifrs-s2")}>
          <option value="ifrs-s2">IFRS S2</option>
          <option value="esrs-e1">ESRS E1</option>
        </select>
      </label>
      <FrameworkDraft key={framework} {...props} framework={framework} />
    </section>
  );
}
