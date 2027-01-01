import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { fy, isDate, precise, yearOf } from "../model";
import type { Workspace } from "../useWorkspace";
import { Action } from "../reports/Shared";
import { embeddedEmissions, footprint, required } from "./calculations";
import { TextField } from "./fields";
import { useWorkpaper } from "./useWorkpaper";

const text = z.string().max(1000);
const stages = ["Materials", "Inbound transport", "Production energy", "Process emissions", "Packaging", "Production waste"];
const lineSchema = z.object({
  stage: text, label: text, quantity: text, unit: text, factor: text, share: text, source: text,
});
const productSchema = z.object({
  name: text, sku: text, site: text, boundary: text, output: text, unit: text, allocation: text,
  inputs: z.array(lineSchema).max(100),
});
const blankLine = () => ({ stage: stages[0], label: "", quantity: "", unit: "", factor: "", share: "100", source: "" });
const blankProduct = () => ({ name: "", sku: "", site: "", boundary: "", output: "", unit: "", allocation: "", inputs: [blankLine()] });
const shipmentSchema = z.object({
  installation: text, goods: text, cn: text, origin: text, date: text, mass: text, direct: text,
  indirect: text, includeIndirect: z.boolean(), basis: z.enum(["actual", "default"]), source: text,
});
const blankShipment = (): z.infer<typeof shipmentSchema> => ({
  installation: "", goods: "", cn: "", origin: "IN", date: "", mass: "", direct: "", indirect: "",
  includeIndirect: false, basis: "actual", source: "",
});
const officialTemplate = "https://taxation-customs.ec.europa.eu/news/cbam-operators-emissions-report-template-now-available-2026-12-18_en";

function workpaperCsv(name: string, rows: (number | string)[][]) {
  download(name, Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
}

function ProductFootprint({ w }: { w: Workspace }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "footprint", productSchema, blankProduct);
  const [calculated, setCalculated] = useState<ReturnType<typeof footprint>>();
  const [error, setError] = useState("");
  function update(patch: Partial<typeof state>) {
    set({ ...state, ...patch });
    setCalculated(undefined);
    setError("");
  }
  function calculate() {
    setCalculated(undefined);
    setError("");
    try {
      for (const [field, label] of [["name", "the product name"], ["site", "the installation"],
        ["unit", "the output unit"], ["boundary", "the cradle-to-gate boundary"]] as const)
        required(state[field], label);
      if (state.inputs.some((line) => Number(line.share) !== 100))
        required(state.allocation, "the basis for shared input allocation");
      setCalculated(footprint(state.output, state.inputs));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check product inputs.");
    }
  }
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Cradle-to-gate product footprint</h2>
      <p>Use physical quantities and documented factors for one production batch. Include the relevant upstream inputs and allocate shared inputs by a documented basis.</p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        <div className="rp-grid">
          <TextField label="Product name" value={state.name} update={(name) => update({ name })} />
          <TextField label="Product code (optional)" value={state.sku} update={(sku) => update({ sku })} />
          <TextField label="Production installation" value={state.site} update={(site) => update({ site })} />
          <TextField label="Usable batch output" type="number" value={state.output} update={(output) => update({ output })} />
          <TextField label="Product output unit" value={state.unit} update={(unit) => update({ unit })} />
          <TextField label="Boundary and exclusions" multiline maxLength={1000} value={state.boundary} update={(boundary) => update({ boundary })} />
          <TextField label="Shared input allocation basis" multiline maxLength={1000} value={state.allocation} update={(allocation) => update({ allocation })} />
        </div>
        {state.inputs.map((input, index) => {
          function patch(value: Partial<typeof input>) {
            update({ inputs: state.inputs.map((row, i) => i === index ? { ...row, ...value } : row) });
          }
          return (
            <fieldset className="rp-item zg-stack" key={index}>
              <legend>Input {index + 1}</legend>
              <div className="rp-grid">
                <label className="zg-label">Life cycle stage
                  <select value={input.stage} onChange={(event) => patch({ stage: event.target.value })}>
                    {stages.map((stage) => <option key={stage}>{stage}</option>)}
                  </select>
                </label>
                <TextField label="Input or process" value={input.label} update={(label) => patch({ label })} />
                <TextField label="Input quantity" type="number" value={input.quantity} update={(quantity) => patch({ quantity })} />
                <TextField label="Input unit" value={input.unit} update={(unit) => patch({ unit })} />
                <TextField label="kg CO₂e per input unit" type="number" value={input.factor} update={(factor) => patch({ factor })} />
                <TextField label="Allocated to this product (%)" type="number" value={input.share} update={(share) => patch({ share })} />
                <TextField label="Factor source and year" value={input.source} update={(source) => patch({ source })} />
              </div>
              {state.inputs.length > 1 && (
                <div><button className="zg-link" onClick={() => update({ inputs: state.inputs.filter((_, i) => i !== index) })}>Remove input {index + 1}</button></div>
              )}
            </fieldset>
          );
        })}
        <div className="rp-row">
          <button className="zg-btn" disabled={state.inputs.length >= 100}
            onClick={() => update({ inputs: [...state.inputs, blankLine()] })}>Add footprint input</button>
          <button className="zg-btn" onClick={() => save()}>Save product draft</button>
        </div>
      </fieldset>
      <div><button className="zg-btn primary" onClick={calculate}>Calculate product footprint</button></div>
      {error && <p role="alert">{error}</p>}
      {calculated && (
        <>
          <p role="status">{precise(calculated.total)} kg CO₂e per batch · {precise(calculated.intensity)} kg CO₂e per {state.unit}</p>
          <div><Action run={async () => {
            await w.verifyExport();
            workpaperCsv("ZeroGraph-product-footprint.csv", [
              ["Financial year", "Product", "Code", "Installation", "Boundary", "Allocation basis", "Batch output", "Output unit", "Stage",
                "Input", "Input quantity", "Input unit", "kg CO2e per input unit", "Allocated share (%)", "Factor reference",
                "Allocated kg CO2e", "Batch kg CO2e", "kg CO2e per output unit"],
              ...calculated.lines.map((row) => [fy(w.year), state.name, state.sku, state.site, state.boundary, state.allocation, calculated.output,
                state.unit, row.stage, row.label, row.quantity, row.unit, row.factor, row.share, row.source, row.kg,
                calculated.total, calculated.intensity]),
            ]);
          }}>Download product footprint CSV</Action></div>
        </>
      )}
    </section>
  );
}

function CbamShipment({ w }: { w: Workspace }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "cbam", shipmentSchema, blankShipment);
  const [calculated, setCalculated] = useState<ReturnType<typeof embeddedEmissions>>();
  const [error, setError] = useState("");
  function update(patch: Partial<typeof state>) {
    set({ ...state, ...patch });
    setCalculated(undefined);
    setError("");
  }
  function calculate() {
    setCalculated(undefined);
    setError("");
    try {
      required(state.installation, "the installation or supplier");
      required(state.goods, "the goods description");
      required(state.source, "the installation report or official default reference");
      if (!/^\d{8}$/.test(state.cn.trim())) throw Error("Enter the eight-digit CN code from your records.");
      if (!/^[a-z]{2}$/i.test(state.origin.trim())) throw Error("Enter a two-letter country of origin code.");
      if (!isDate(state.date) || yearOf(state.date) !== w.year)
        throw Error("Use a shipment date within " + fy(w.year) + ".");
      setCalculated(embeddedEmissions(state));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check shipment inputs.");
    }
  }
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>CBAM shipment preparation</h2>
      <p>Use the applicable embedded emissions intensities from your operator report or official defaults. Confirm the CN code, production route and whether indirect emissions apply before sharing the figures.</p>
      <p><a className="zg-link" href={officialTemplate} target="_blank" rel="noreferrer">European Commission operator report template</a></p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        <div className="rp-grid">
          <TextField label="CBAM production installation or supplier" value={state.installation} update={(installation) => update({ installation })} />
          <TextField label="CBAM goods description" value={state.goods} update={(goods) => update({ goods })} />
          <TextField label="CN code" maxLength={8} value={state.cn} update={(cn) => update({ cn })} />
          <TextField label="Country of origin code" maxLength={2} value={state.origin} update={(origin) => update({ origin })} />
          <TextField label="Shipment date" type="date" value={state.date} update={(date) => update({ date })} />
          <TextField label="Net shipment mass (tonnes)" type="number" value={state.mass} update={(mass) => update({ mass })} />
          <label className="zg-label">Intensity basis
            <select value={state.basis} onChange={(event) => update({ basis: event.target.value === "default" ? "default" : "actual" })}>
              <option value="actual">Actual operator data</option><option value="default">Official defaults</option>
            </select>
          </label>
          <TextField label="Direct embedded intensity (tCO₂e/t)" type="number" value={state.direct} update={(direct) => update({ direct })} />
          <TextField label="Operator report or official default reference" multiline maxLength={1000}
            value={state.source} update={(source) => update({ source })} />
        </div>
        <label><input type="checkbox" checked={state.includeIndirect}
          onChange={(event) => update({ includeIndirect: event.target.checked })} /> Include indirect emissions for this shipment</label>
        {state.includeIndirect && <TextField label="Indirect embedded intensity (tCO₂e/t)" type="number"
          value={state.indirect} update={(indirect) => update({ indirect })} />}
        <div><button className="zg-btn" onClick={() => save()}>Save CBAM draft</button></div>
      </fieldset>
      <div><button className="zg-btn primary" onClick={calculate}>Calculate shipment emissions</button></div>
      {error && <p role="alert">{error}</p>}
      {calculated && (
        <>
          <p role="status">{precise(calculated.total)} tCO₂e embedded in the shipment · {state.includeIndirect ? "Direct and indirect" : "Direct only"}</p>
          <div><Action run={async () => {
            await w.verifyExport();
            workpaperCsv("ZeroGraph-CBAM-shipment-draft.csv", [
              ["Status", "Shipment date", "Calendar year", "Installation or supplier", "Goods", "CN code", "Country", "Net mass t",
                "Basis", "Reference", "Direct tCO2e per t", "Indirect included", "Indirect tCO2e per t", "Direct tCO2e", "Indirect tCO2e", "Total tCO2e"],
              ["Preparation draft", state.date, state.date.slice(0, 4), state.installation, state.goods, state.cn.trim(),
                state.origin.trim().toUpperCase(), calculated.mass, state.basis, state.source, calculated.direct,
                state.includeIndirect ? "Yes" : "No", calculated.indirect ?? "", calculated.directTotal,
                calculated.indirectTotal ?? "", calculated.total],
            ]);
          }}>Download CBAM shipment worksheet</Action></div>
        </>
      )}
    </section>
  );
}

export function ProductReports({ w }: { w: Workspace }) {
  return (
    <div className="zg-stack">
      <p>Workpapers are saved in this browser for the selected workspace and financial year. Use the CSV exports to keep a separate copy. The shipment worksheet supports preparation for the official template.</p>
      <ProductFootprint w={w} />
      <CbamShipment w={w} />
    </div>
  );
}
