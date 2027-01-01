import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { fy } from "../model";
import type { Workspace } from "../useWorkspace";
import type { Exchange } from "../reports/api";
import { Action } from "../reports/Shared";
import { required } from "./calculations";
import { TextField } from "./fields";
import { useWorkpaper } from "./useWorkpaper";

const dimensions = [
  ["coverage", "Emissions inventory coverage"],
  ["evidence", "Emissions data quality"],
  ["targets", "Reduction targets and actions"],
  ["progress", "Measured reduction progress"],
] as const;
const level = z.number().int().min(0).max(5);
const schema = z.object({ scorecards: z.array(z.object({
  id: z.string().max(80), firm: z.string().max(130), assessor: z.string().max(120),
  basis: z.string().max(1000), coverage: level, evidence: level, targets: level, progress: level,
})).max(100) });
const initial = (): z.infer<typeof schema> => ({ scorecards: [] });

export function SupplierScorecards({ w, requests }: { w: Workspace; requests: Exchange[] }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "supplier-scorecards", schema, initial);
  const [selected, select] = useState("");
  const scored = new Set(state.scorecards.map((entry) => entry.id));
  const available = requests.filter((request) => request.kind === "supplier" && !request.revoked && !scored.has(request.id));
  function score(card: (typeof state.scorecards)[number]) {
    const values = dimensions.map(([key]) => card[key]);
    return values.includes(0) ? null : values.reduce((total, value) => total + value, 0) * 5;
  }
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Supplier climate scorecards</h2>
      <p>Assess a supplier request against four equally weighted criteria. Use 1 for early evidence, 3 for established practice and 5 for strong documented practice. Leave a criterion unassessed if evidence is unavailable.</p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        <div className="rp-row">
          <label className="zg-label">Supplier request to assess
            <select value={selected} onChange={(event) => select(event.target.value)}>
              <option value="">Choose a supplier request</option>
              {available.map((request) => <option key={request.id} value={request.id}>{request.firm} · {request.topic}</option>)}
            </select>
          </label>
          <button className="zg-btn" disabled={!selected || state.scorecards.length >= 100} onClick={() => {
            const request = available.find((entry) => entry.id === selected);
            if (!request) return;
            set({ scorecards: [...state.scorecards, { id: request.id, firm: request.firm, assessor: "", basis: "",
              coverage: 0, evidence: 0, targets: 0, progress: 0 }] });
            select("");
          }}>Add supplier scorecard</button>
        </div>
        {state.scorecards.map((card, index) => {
          function update(patch: Partial<typeof card>) {
            set({ scorecards: state.scorecards.map((entry, i) => i === index ? { ...entry, ...patch } : entry) });
          }
          return (
            <fieldset className="rp-item zg-stack" key={card.id}>
              <legend>{card.firm}</legend>
              <div className="rp-grid">
                {dimensions.map(([key, label]) => (
                  <label className="zg-label" key={key}>{label}
                    <select value={card[key]} onChange={(event) => update({ [key]: Number(event.target.value) })}>
                      <option value={0}>Unassessed</option>
                      {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                ))}
                <TextField label="Assessor" value={card.assessor} update={(assessor) => update({ assessor })} />
                <TextField label="Assessment evidence and rationale" multiline maxLength={1000}
                  value={card.basis} update={(basis) => update({ basis })} />
              </div>
              <p>{score(card) === null ? "Complete all four criteria for a score." : "Climate practice score " + score(card) + " / 100"}</p>
              <div><button className="zg-link" onClick={() =>
                set({ scorecards: state.scorecards.filter((_, i) => i !== index) })}>Remove scorecard</button></div>
            </fieldset>
          );
        })}
        <div><button className="zg-btn" onClick={() => save()}>Save supplier scorecards</button></div>
      </fieldset>
      <div><Action disabled={!state.scorecards.length} run={async () => {
        await w.verifyExport();
        for (const card of state.scorecards) {
          if (score(card) !== null) {
            required(card.assessor, "the assessor for " + card.firm);
            required(card.basis, "the assessment evidence for " + card.firm);
          }
        }
        download("ZeroGraph-supplier-climate-scorecards.csv", Papa.unparse([
          ["FY", "Supplier", "Request", ...dimensions.map(([, label]) => label), "Score / 100", "Assessor", "Evidence"],
          ...state.scorecards.map((card) => [
            fy(w.year), card.firm, card.id, ...dimensions.map(([key]) => card[key] || ""),
            score(card) ?? "", card.assessor, card.basis,
          ]),
        ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
      }}>Download supplier scorecards</Action></div>
      <p>Scorecards are review judgments, stored in this browser for the selected workspace.</p>
    </section>
  );
}
