import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { fy } from "../model";
import type { Workspace } from "../useWorkspace";
import { Action } from "../reports/Shared";
import { required } from "./calculations";
import { TextField } from "./fields";
import { useWorkpaper } from "./useWorkpaper";

const text = z.string().max(200);
const level = z.number().int().min(1).max(5);
const fields = { topic: text, owner: text, evidence: z.string().max(1000), response: z.string().max(1000), first: level, second: level };
const schema = z.object({
  risk: z.array(z.object({ ...fields, type: z.enum(["Physical", "Transition"]), horizon: text })).max(100),
  material: z.array(z.object({ ...fields, stakeholder: text })).max(100),
  threshold: level,
});
type Register = z.infer<typeof schema>;
const initial = (): Register => ({ risk: [], material: [], threshold: 4 });
const base = () => ({ topic: "", owner: "", evidence: "", response: "", first: 1, second: 1 });
type BaseEntry = ReturnType<typeof base>;

function Level({ label, value, change }: { label: string; value: number; change: (value: number) => void }) {
  return <label className="zg-label">{label}
    <select value={value} onChange={(event) => change(Number(event.target.value))}>
      {["1 · Very low", "2 · Low", "3 · Moderate", "4 · High", "5 · Very high"].map((option, index) =>
        <option key={option} value={index + 1}>{option}</option>)}
    </select>
  </label>;
}

function EntryFields<T extends BaseEntry>({ row, change, risk }: {
  row: T; change: (value: Partial<BaseEntry>) => void; risk: boolean;
}) {
  return (
    <div className="rp-grid">
      <TextField label={risk ? "Risk description" : "Sustainability topic"} value={row.topic} update={(topic) => change({ topic })} />
      <TextField label={risk ? "Risk owner" : "Topic owner"} value={row.owner} update={(owner) => change({ owner })} />
      <Level label={risk ? "Likelihood" : "Impact materiality"} value={row.first} change={(first) => change({ first })} />
      <Level label={risk ? "Severity" : "Financial materiality"} value={row.second} change={(second) => change({ second })} />
      <TextField label="Evidence and scoring rationale" multiline maxLength={1000} value={row.evidence}
        update={(evidence) => change({ evidence })} />
      <TextField label={risk ? "Mitigation and monitoring action" : "Decision and reporting action"} multiline maxLength={1000}
        value={row.response} update={(response) => change({ response })} />
    </div>
  );
}

export function Assessments({ w }: { w: Workspace }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "assessments", schema, initial);
  const [mode, setMode] = useState<"risk" | "material">("risk");
  const csv = (name: string, rows: (string | number)[][]) => download(name, Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Climate risk and materiality</h2>
      <p>Record judgments and supporting evidence for {fy(w.year)}. Keep the scoring basis consistent across sites, stakeholders and assessments. Drafts are stored in this browser.</p>
      <label className="zg-label">Assessment register
        <select value={mode} onChange={(event) => setMode(event.target.value === "risk" ? "risk" : "material")}>
          <option value="risk">Climate risk register</option>
          <option value="material">Double materiality register</option>
        </select>
      </label>
      <fieldset className="zg-stack" disabled={!canEdit}>
        {mode === "risk" ? (
          <>
            <p>Score likelihood and severity from 1 to 5. Their product gives a screening score between 1 and 25.</p>
            {state.risk.map((row, index) => {
              const change = (patch: Partial<typeof row>) =>
                set({ ...state, risk: state.risk.map((entry, i) => i === index ? { ...entry, ...patch } : entry) });
              return (
                <fieldset key={index} className="rp-item zg-stack">
                  <legend>Climate risk {index + 1}</legend>
                  <EntryFields row={row} change={change} risk />
                  <div className="rp-grid">
                    <label className="zg-label">Risk category
                      <select value={row.type} onChange={(event) => change({ type: event.target.value === "Physical" ? "Physical" : "Transition" })}>
                        <option>Physical</option><option>Transition</option>
                      </select>
                    </label>
                    <TextField label="Exposure location and time horizon" value={row.horizon} update={(horizon) => change({ horizon })} />
                  </div>
                  <p>Screening score {row.first * row.second} of 25</p>
                  <div><button className="zg-link" onClick={() =>
                    set({ ...state, risk: state.risk.filter((_, i) => i !== index) })}>Remove climate risk {index + 1}</button></div>
                </fieldset>
              );
            })}
            <div><button className="zg-btn" disabled={state.risk.length >= 100} onClick={() =>
              set({ ...state, risk: [...state.risk, { ...base(), type: "Physical", horizon: "" }] })}>Add climate risk</button></div>
          </>
        ) : (
          <>
            <p>Score impacts on people or the environment separately from financial effects on the business. Either score reaching the chosen threshold flags the topic for review.</p>
            <Level label="Materiality screening threshold" value={state.threshold} change={(threshold) => set({ ...state, threshold })} />
            {state.material.map((row, index) => {
              const change = (patch: Partial<typeof row>) =>
                set({ ...state, material: state.material.map((entry, i) => i === index ? { ...entry, ...patch } : entry) });
              return (
                <fieldset key={index} className="rp-item zg-stack">
                  <legend>Materiality topic {index + 1}</legend>
                  <EntryFields row={row} change={change} risk={false} />
                  <TextField label="Stakeholders consulted and perspective" value={row.stakeholder} update={(stakeholder) => change({ stakeholder })} />
                  <p>{Math.max(row.first, row.second) >= state.threshold ? "Flagged for materiality review" : "Below screening threshold"}</p>
                  <div><button className="zg-link" onClick={() =>
                    set({ ...state, material: state.material.filter((_, i) => i !== index) })}>Remove topic {index + 1}</button></div>
                </fieldset>
              );
            })}
            <div><button className="zg-btn" disabled={state.material.length >= 100} onClick={() =>
              set({ ...state, material: [...state.material, { ...base(), stakeholder: "" }] })}>Add materiality topic</button></div>
          </>
        )}
        <div><button className="zg-btn" onClick={() => save()}>Save assessment drafts</button></div>
      </fieldset>
      <div><Action disabled={!state[mode].length} run={async () => {
        await w.verifyExport();
        for (const row of state[mode]) {
          required(row.topic, "each topic or risk description");
          required(row.owner, "each assessment owner");
          required(row.evidence, "a scoring basis for each assessment");
        }
        if (mode === "risk") {
          csv("ZeroGraph-climate-risk.csv", [
            ["FY", "Risk", "Category", "Exposure and horizon", "Owner", "Likelihood", "Severity", "Screening score", "Evidence", "Response"],
            ...state.risk.map((row) => [fy(w.year), row.topic, row.type, row.horizon, row.owner,
              row.first, row.second, row.first * row.second, row.evidence, row.response]),
          ]);
        } else {
          csv("ZeroGraph-double-materiality.csv", [
            ["FY", "Topic", "Owner", "Stakeholders", "Impact materiality", "Financial materiality", "Threshold", "Review flag", "Evidence", "Response"],
            ...state.material.map((row) => [fy(w.year), row.topic, row.owner, row.stakeholder,
              row.first, row.second, state.threshold, Math.max(row.first, row.second) >= state.threshold ? "Review" : "", row.evidence, row.response]),
          ]);
        }
      }}>Download {mode === "risk" ? "climate risk" : "materiality"} CSV</Action></div>
    </section>
  );
}
