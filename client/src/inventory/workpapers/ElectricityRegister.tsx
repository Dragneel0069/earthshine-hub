import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { fy, precise } from "../model";
import type { Workspace } from "../useWorkspace";
import type { Entry } from "../reports/api";
import { Action } from "../reports/Shared";
import { useWorkpaper } from "./useWorkpaper";
import { electricityBySite, matchElectricity, type Instrument } from "./electricity";
import { TextField } from "./fields";

const text = z.string().max(1000);
const schema = z.object({
  instruments: z.array(z.object({
    type: z.enum(["Certificate", "Power purchase agreement"]),
    reference: text, facility: text, kwh: text, factor: text, evidence: text, eligible: z.boolean(),
  })).max(100),
  residual: text, residualSource: text,
});
const initial = (): z.infer<typeof schema> => ({ instruments: [], residual: "", residualSource: "" });
const blank = (): Instrument => ({ type: "Certificate", reference: "", facility: "", kwh: "",
  factor: "", evidence: "", eligible: false });

export function ElectricityRegister({ w, rows, apply }: {
  w: Workspace; rows: Entry[]; apply: (market: string, marketNote: string) => void;
}) {
  const { state, set, save, canEdit } = useWorkpaper(w, "electricity-instruments", schema, initial);
  const [results, setResults] = useState<ReturnType<typeof matchElectricity>>();
  const [message, setMessage] = useState("");
  const facilities = Array.from(new Set(rows.filter((row) => row.factor.scope === 2 && row.site).map((row) => row.site))).sort();
  function revise(next: typeof state) {
    set(next);
    setResults(undefined);
    setMessage("");
  }
  return (
    <details>
      <summary>Reconcile certificates and power purchase agreements</summary>
      <div className="zg-stack">
        <p>Record each certificate claim or agreement for {fy(w.year)}. Confirm vintage, market, retirement or eligibility and exclusive ownership before applying it. Quantities are matched to purchased electricity by facility. Record a single claim for electricity covered by both a contract and its associated certificate.</p>
        <fieldset disabled={!canEdit} className="zg-stack">
          {state.instruments.map((instrument, index) => {
            const change = (patch: Partial<Instrument>) => revise({ ...state,
              instruments: state.instruments.map((item, i) => i === index ? { ...item, ...patch } : item) });
            return (
              <fieldset key={index} className="rp-item zg-stack">
                <legend>Electricity instrument {index + 1}</legend>
                <div className="rp-grid">
                  <label className="zg-label">Instrument type
                    <select value={instrument.type} onChange={(event) => change({ type: event.target.value === "Certificate" ? "Certificate" : "Power purchase agreement" })}>
                      <option>Certificate</option><option>Power purchase agreement</option>
                    </select>
                  </label>
                  <TextField label="Certificate or agreement reference" value={instrument.reference}
                    update={(reference) => change({ reference })} />
                  <label className="zg-label">Matched facility
                    <select value={instrument.facility} onChange={(event) => change({ facility: event.target.value })}>
                      <option value="">Choose a recorded facility</option>
                      {instrument.facility && !facilities.includes(instrument.facility) && (
                        <option value={instrument.facility}>{instrument.facility} (no current purchases)</option>
                      )}
                      {facilities.map((facility) => <option key={facility}>{facility}</option>)}
                    </select>
                  </label>
                  <TextField label="Eligible electricity (kWh)" type="number" value={instrument.kwh} update={(kwh) => change({ kwh })} />
                  <TextField label="Instrument factor (kg CO₂e/kWh)" type="number" value={instrument.factor} update={(factor) => change({ factor })} />
                  <TextField label="Vintage, market, retirement and factor evidence" multiline maxLength={1000}
                    value={instrument.evidence} update={(evidence) => change({ evidence })} />
                </div>
                <label><input type="checkbox" checked={instrument.eligible} onChange={(event) => change({ eligible: event.target.checked })} />
                  {" "}I reviewed this instrument and confirmed its eligibility for this claim.</label>
                <div><button className="zg-link" onClick={() =>
                  revise({ ...state, instruments: state.instruments.filter((_, i) => i !== index) })}>Remove instrument {index + 1}</button></div>
              </fieldset>
            );
          })}
          <div className="rp-grid">
            <TextField label="Unmatched electricity factor (kg CO₂e/kWh)" type="number" value={state.residual}
              update={(residual) => revise({ ...state, residual })} />
            <TextField label="Residual mix or fallback source" value={state.residualSource}
              update={(residualSource) => revise({ ...state, residualSource })} />
          </div>
          <div className="rp-row">
            <button className="zg-btn" disabled={state.instruments.length >= 100}
              onClick={() => revise({ ...state, instruments: [...state.instruments, blank()] })}>Add electricity instrument</button>
            <button className="zg-btn" onClick={() => save()}>Save instrument drafts</button>
          </div>
        </fieldset>
        <div><button className="zg-btn primary" onClick={() => {
          setMessage("");
          try { setResults(matchElectricity(rows, state.instruments, state.residual, state.residualSource)); }
          catch (cause) { setResults(undefined); setMessage(cause instanceof Error ? cause.message : "Check instruments."); }
        }}>Calculate electricity reconciliation</button></div>
        {message && <p role="status">{message}</p>}
        {results && (
          <>
            <p>{precise(results.total)} tCO₂e · {precise(results.matched)} kWh matched · {precise(results.unmatched)} kWh unmatched · {results.pending} instruments awaiting eligibility review.</p>
            <div className="rp-row">
              <button className="zg-btn" disabled={!canEdit || !!results.pending} onClick={() => {
                const references = results.confirmed.map((item) => item.reference).join(", ");
                const note = "Electricity register. Matched " + precise(results.matched) + " kWh; unmatched " +
                  precise(results.unmatched) + " kWh" + (results.residualRate === null ? "." :
                  " at " + results.residualRate + " kg CO₂e/kWh (" + state.residualSource.trim().slice(0, 250) + ").") +
                  (references ? " Instrument references: " + references.slice(0, 850) + "." : "") +
                  " Retain the register and eligibility evidence with this inventory.";
                apply(String(results.total), note);
                setMessage("Copied into reporting setup. Save the setup to retain the result and export the register separately.");
              }}>Apply reconciled Scope 2 total</button>
              <Action run={async () => {
                await w.verifyExport();
                const sites = electricityBySite(rows);
                download("ZeroGraph-electricity-instruments.csv", Papa.unparse([
                  ["FY", "Type", "Reference", "Facility", "Purchased kWh at facility", "Claim kWh", "Factor kg CO2e/kWh", "Eligibility reviewed", "Evidence"],
                  ...state.instruments.map((row) => [fy(w.year), row.type, row.reference, row.facility,
                    sites.get(row.facility) ?? "", row.kwh, row.factor, row.eligible ? "Yes" : "No", row.evidence]),
                  [fy(w.year), "Unmatched", "", "", "", results.unmatched, results.residualRate ?? "", "", state.residualSource],
                ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
              }}>Download electricity register</Action>
            </div>
          </>
        )}
        <p>Instrument drafts are stored in this browser. Retain the exported register and source evidence for independent review.</p>
      </div>
    </details>
  );
}
