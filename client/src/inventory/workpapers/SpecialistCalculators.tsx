import { useState } from "react";
import Papa from "papaparse";
import { toast } from "sonner";
import { z } from "zod";
import { download } from "../csv";
import { newId, precise } from "../model";
import type { Workspace } from "../useWorkspace";
import { Action } from "../reports/Shared";
import { calculators, type CalculatorDefinition, type CalculatorField } from "./calculatorDefinitions";
import { TextField } from "./fields";
import { SharedDraft } from "./SharedDraft";
import { useWorkpaper } from "./useWorkpaper";

const schema = z.object({
  context: z.string().max(180),
  rows: z.array(z.object({ id: z.uuid(), values: z.record(z.string(), z.string().max(500)) })).max(100),
});

function Field({ field: [, label, options], value, update }: {
  field: CalculatorField; value: string; update: (value: string) => void;
}) {
  return options ? (
    <label className="zg-label">
      {label}
      <select value={value} onChange={(event) => update(event.target.value)}>
        <option value="">Choose an option</option>
        {options.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
      </select>
    </label>
  ) : <TextField label={label} value={value} update={update} maxLength={500} />;
}

function Workpaper({ w, definition }: { w: Workspace; definition: CalculatorDefinition }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "specialist-" + definition.id, schema, () => ({ context: "", rows: [] }));
  const [result, setResult] = useState<ReturnType<CalculatorDefinition["calculate"]>>();
  function edit(next: typeof state) {
    set(next);
    setResult(undefined);
  }
  function calculate() {
    return definition.calculate(state.context, state.rows.map(({ values }) =>
      Object.fromEntries(definition.fields.map(([id]) => [id, values[id] ?? ""]))));
  }
  return (
    <>
      <p>{definition.description}</p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        {definition.context && <TextField label={definition.context[1]} value={state.context} update={(context) => edit({ ...state, context })} />}
        {state.rows.map((row, index) => (
          <fieldset className="rp-item zg-stack" key={row.id}>
            <legend>Line {index + 1}</legend>
            <div className="rp-grid">
              {definition.fields.map((field) => (
                <Field key={field[0]} field={field} value={row.values[field[0]] ?? ""}
                  update={(value) => edit({ ...state, rows: state.rows.map((entry) => entry.id === row.id
                    ? { ...entry, values: { ...entry.values, [field[0]]: value } } : entry) })} />
              ))}
            </div>
            <div><button type="button" className="zg-btn" onClick={() => edit({ ...state, rows: state.rows.filter((entry) => entry.id !== row.id) })}>Remove line {index + 1}</button></div>
          </fieldset>
        ))}
      </fieldset>
      {result && <dl className="rp-grid" aria-live="polite">
        {result.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{typeof value === "number" ? precise(value) : value ?? "Review needed"}</dd></div>)}
      </dl>}
      <div className="rp-row">
        {canEdit && <button type="button" className="zg-btn" disabled={state.rows.length >= 100}
          onClick={() => edit({ ...state, rows: [...state.rows, { id: newId(), values: {} }] })}>Add calculation line</button>}
        {canEdit && <button type="button" className="zg-btn" onClick={() => save()}>Save workpaper</button>}
        <button type="button" className="zg-btn" disabled={!state.rows.length} onClick={() => {
          try { setResult(calculate()); }
          catch (error) { toast.error(error instanceof Error ? error.message : "Review the calculation inputs."); }
        }}>Calculate results</button>
        <Action disabled={!state.rows.length} run={async () => {
          await w.verifyExport();
          const summary = calculate();
          download("ZeroGraph-" + definition.id + "-" + w.year + ".csv", Papa.unparse([
            ["Organization", "FY start", "Workpaper"], [w.name, w.year, definition.title],
            ...(definition.context ? [[definition.context[1], state.context]] : []),
            ["Metric", "Calculated value"], ...summary.map(([label, value]) => [label, value ?? ""]),
            [],
            definition.fields.map(([, label]) => label),
            ...state.rows.map(({ values }) => definition.fields.map(([id]) => values[id] ?? "")),
          ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
        }}>Download workpaper CSV</Action>
      </div>
      <SharedDraft w={w} name={"specialist-" + definition.id} value={state} apply={edit} validate={(data) => schema.parse(data)} />
    </>
  );
}

export function SpecialistCalculators({ w }: { w: Workspace }) {
  const [selection, select] = useState(calculators[0].id);
  const definition = calculators.find((entry) => entry.id === selection);
  if (!definition) return null;
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Specialist calculations</h2>
      <label className="zg-label">
        Calculator
        <select value={selection} onChange={(event) => select(event.target.value)}>
          {calculators.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <Workpaper key={definition.id} w={w} definition={definition} />
    </section>
  );
}
