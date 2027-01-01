import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { newId } from "../model";
import type { Workspace } from "../useWorkspace";
import { jsonFile } from "../reports/api";
import { Action } from "../reports/Shared";
import { TextField } from "./fields";
import type { RegisterDefinition } from "./registerDefinitions";
import { SharedDraft } from "./SharedDraft";
import { useWorkpaper } from "./useWorkpaper";

const statuses = ["Draft", "In review", "Reviewed"] as const;
const recordsSchema = z.array(z.object({
  id: z.uuid(),
  values: z.record(z.string(), z.string().max(1500)),
  owner: z.string().max(150),
  evidence: z.string().max(1500),
  status: z.enum(statuses),
})).max(100);
type RecordRow = z.infer<typeof recordsSchema>[number];

function Register({ w, definition }: { w: Workspace; definition: RegisterDefinition }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "evidence-register-" + definition.id, recordsSchema, () => []);
  const complete = (row: RecordRow) => definition.required.every((id) => row.values[id]?.trim()) && !!row.evidence.trim();
  const sheets = [
    ["Organization", "FY start", ...definition.fields.map(([, title]) => title), "Owner", "Evidence", "Review status", "Required fields and evidence"],
    ...state.map((row) => [w.name, w.year, ...definition.fields.map(([id]) => row.values[id] ?? ""),
      row.owner, row.evidence, row.status, complete(row) ? "Recorded" : "Needs input"]),
  ];
  function change(id: string, patch: Partial<RecordRow>) {
    set(state.map((row) => row.id === id ? { ...row, ...patch } : row));
  }
  return (
    <>
      <p>{definition.description}</p>
      {definition.source && <a className="zg-link" href={definition.source[1]} target="_blank" rel="noreferrer">{definition.source[0]}</a>}
      <p>Preparation register · {state.filter(complete).length} of {state.length} entries contain the required information and an evidence reference.</p>
      {state.map((row, index) => (
        <fieldset key={row.id} className="rp-item zg-stack" disabled={!canEdit}>
          <legend>Entry {index + 1}</legend>
          <div className="rp-grid">
            {definition.fields.map(([id, label]) => (
              <TextField key={id} label={label} value={row.values[id] ?? ""} multiline maxLength={1500}
                update={(value) => change(row.id, { values: { ...row.values, [id]: value }, status: "Draft" })} />
            ))}
            <TextField label="Owner" value={row.owner} maxLength={150} update={(owner) => change(row.id, { owner, status: "Draft" })} />
            <TextField label="Evidence reference" value={row.evidence} maxLength={1500} multiline
              update={(evidence) => change(row.id, { evidence, status: "Draft" })} />
            <label className="zg-label">
              Review status
              <select value={row.status} onChange={(event) => change(row.id, { status: event.target.value as RecordRow["status"] })}>
                {statuses.map((status) => <option key={status} disabled={status === "Reviewed" && (!complete(row) || !row.owner.trim())}>{status}</option>)}
              </select>
            </label>
          </div>
          <div><button className="zg-btn" type="button" onClick={() => set(state.filter(({ id }) => id !== row.id))}>Remove entry {index + 1}</button></div>
        </fieldset>
      ))}
      <div className="rp-row">
        {canEdit && <button className="zg-btn" type="button" disabled={state.length >= 100}
          onClick={() => set([...state, { id: newId(), values: {}, owner: "", evidence: "", status: "Draft" }])}>Add register entry</button>}
        {canEdit && <button className="zg-btn" type="button" onClick={() => save()}>Save register</button>}
        <Action disabled={!state.length} run={async () => {
          await w.verifyExport();
          download("ZeroGraph-" + definition.id + "-" + w.year + ".csv", Papa.unparse(sheets, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
        }}>Download register CSV</Action>
        {definition.id === "product-passport" && <Action disabled={!state.length} run={async () => {
          await w.verifyExport();
          jsonFile("product-passport-working-data-" + w.year, {
            schema: "zerograph.product-passport-draft.v1",
            organization: w.name,
            reportingYear: w.year,
            entries: state.map((row) => ({
              ...row.values, evidence: row.evidence, status: row.status, readyForReview: complete(row),
            })),
          });
        }}>Download passport working data</Action>}
      </div>
      <SharedDraft w={w} name={"evidence-register-" + definition.id} value={state} apply={set} validate={(data) => recordsSchema.parse(data)} />
    </>
  );
}

export function EvidenceRegisters({ w, title, definitions }: {
  w: Workspace; title: string; definitions: readonly RegisterDefinition[];
}) {
  const [selection, select] = useState(definitions[0].id);
  const definition = definitions.find((entry) => entry.id === selection);
  if (!definition) return null;
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>{title}</h2>
      <label className="zg-label">
        Register
        <select value={selection} onChange={(event) => select(event.target.value)}>
          {definitions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <Register key={definition.id} w={w} definition={definition} />
    </section>
  );
}
