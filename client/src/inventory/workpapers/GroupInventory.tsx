import { useState } from "react";
import Papa from "papaparse";
import { download } from "../csv";
import { fy, precise } from "../model";
import type { Workspace } from "../useWorkspace";
import { report, reportIdPattern, sum, type Inventory, type Snapshot } from "../reports/api";
import { Action } from "../reports/Shared";
import { required } from "./calculations";
import { consolidate, type EntityInventory } from "./consolidation";
import { TextField } from "./fields";

type Source = { org: string; reportId: string; ownership: string };
const blank = (): Source => ({ org: "", reportId: "", ownership: "100" });
const display = (value: number | null) => value === null ? "—" : precise(value);

export function GroupInventory({ w }: { w: Workspace }) {
  const [sources, setSources] = useState<Source[]>(() => [{ ...blank(), org: w.id }, blank()]);
  const [method, setMethod] = useState<"control" | "equity">("control");
  const [eliminations, setEliminations] = useState<[string, string, string]>(["", "", ""]);
  const [boundary, setBoundary] = useState("");
  const [basis, setBasis] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof calculate>>>();
  const orgs = w.organizations.filter((org) => org.is_active);

  async function calculate() {
    await w.verifyExport();
    const groupBoundary = required(boundary, "the group boundary");
    if (eliminations.some((value) => value.trim() && Number(value) !== 0))
      required(basis, "the elimination sources and rationale");
    const selected = new Set<string>();
    const allowed = new Map(orgs.map((org) => [org.id, org.name]));
    const entities: (EntityInventory & { name: string; version: number; digest: string })[] = [];
    for (const source of sources) {
      const name = allowed.get(source.org);
      if (!name || !reportIdPattern.test(source.reportId.trim()))
        throw Error("Choose an accessible organization and a complete issued report ID for every row.");
      if (selected.has(source.org)) throw Error("Select one inventory per organization.");
      selected.add(source.org);
      const id = source.reportId.trim().toLowerCase();
      let snapshot: Snapshot;
      try {
        snapshot = await report<Snapshot>("view", { org: source.org, year: w.year, id });
      } catch {
        throw Error("Could not load an issued inventory for " + name + ". Check the year, report ID and your report permissions.");
      }
      if (snapshot.meta.state !== "issued" || snapshot.meta.id !== id || snapshot.pack.year !== w.year)
        throw Error("Choose a current issued inventory in " + fy(w.year) + " for " + name + ".");
      const scopes = ([1, 2, 3] as const).map((scope) => {
        const rows = snapshot.pack.rows.filter((row) => row.factor.scope === scope);
        return rows.length ? sum(rows) / 1000 : null;
      }) as EntityInventory["scopes"];
      entities.push({ organization: source.org, name, reportId: id, scopes, ownership: source.ownership,
        version: snapshot.meta.version, digest: snapshot.meta.digest });
    }
    return { ...consolidate(entities, method, eliminations), inputs: entities, boundary: groupBoundary };
  }

  async function run(exportCsv = false) {
    setBusy(true);
    setPreview(undefined);
    try {
      const result = await calculate();
      setPreview(result);
      if (exportCsv) {
        const metadata = [fy(w.year), method === "equity" ? "Equity share" : "Control", result.boundary, basis];
        download("ZeroGraph-group-inventory-draft.csv", Papa.unparse([
          ["Draft financial year", "Method", "Group boundary", "Elimination basis", "Row type", "Organization / scope",
            "Issued report ID", "Version", "Snapshot digest", "Included share %", "Entity scope 1 tCO2e",
            "Entity scope 2 tCO2e", "Entity scope 3 tCO2e", "Subtotal tCO2e", "Eliminated tCO2e", "Group balance tCO2e", "Entities with missing scope"],
          ...result.inputs.map((row, index) => [
            ...metadata, "Source", row.name, row.reportId, row.version, row.digest, result.entities[index].share * 100,
            ...result.entities[index].included.map((value) => value ?? ""), "", "", "", "",
          ]),
          ...result.scopes.map((row) => [
            ...metadata, "Scope balance", "Scope " + row.scope, "", "", "", "", "", "", "", row.subtotal ?? "",
            row.deduction, row.result ?? "", row.missing,
          ]),
          [...metadata, "Group total", "", "", "", "", "", "", "", "", "", "", result.total ?? "", ""],
        ], { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ }));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Group emissions consolidation</h2>
      <p>Combine current issued inventories for {fy(w.year)} from organizations you can access. Document how the entities fit within the group boundary and avoid including the same operations in more than one source. The worksheet uses the location-based Scope 2 figures and leaves the issued inventories unchanged.</p>
      {orgs.length < 2 ? (
        <p>Group consolidation needs access to at least two active organizations with issued inventories for the same year.</p>
      ) : (
        <>
          <fieldset className="zg-stack" disabled={busy} onChange={() => setPreview(undefined)}>
            <label className="zg-label">Consolidation method
              <select value={method} onChange={(event) => setMethod(event.target.value === "equity" ? "equity" : "control")}>
                <option value="control">Control · 100% of included operations</option>
                <option value="equity">Equity share</option>
              </select>
            </label>
            <TextField label="Group boundary and subsidiaries" multiline maxLength={1000} value={boundary} update={setBoundary} />
            {sources.map((source, index) => {
              function change(patch: Partial<Source>) {
                setSources(sources.map((row, i) => i === index ? { ...row, ...patch } : row));
              }
              return (
                <fieldset className="rp-item zg-stack" key={index}>
                  <legend>Entity inventory {index + 1}</legend>
                  <div className="rp-grid">
                    <label className="zg-label">Source organization
                      <select value={source.org} onChange={(event) => change({ org: event.target.value, reportId: "" })}>
                        <option value="">Choose organization</option>
                        {orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
                      </select>
                    </label>
                    <TextField label="Issued report ID" value={source.reportId} update={(reportId) => change({ reportId })} maxLength={36} />
                    {method === "equity" && <TextField label="Equity share (%)" type="number" value={source.ownership}
                      update={(ownership) => change({ ownership })} />}
                  </div>
                  <div><Action disabled={busy || !source.org} run={async () => {
                    setBusy(true);
                    try {
                      const inventory = await report<Inventory>("load", { org: source.org, year: w.year });
                      const issued = inventory.versions.filter((version) => version.state === "issued");
                      if (issued.length !== 1 || !reportIdPattern.test(issued[0].id))
                        throw Error("A single current issued inventory is required for that organization and financial year.");
                      change({ reportId: issued[0].id });
                      setPreview(undefined);
                    } finally {
                      setBusy(false);
                    }
                  }}>Find current issued report</Action></div>
                  {sources.length > 2 && <div><button className="zg-link" onClick={() => {
                    setSources(sources.filter((_, i) => i !== index));
                    setPreview(undefined);
                  }}>Remove entity {index + 1}</button></div>}
                </fieldset>
              );
            })}
            <div><button className="zg-btn" disabled={sources.length >= Math.min(20, orgs.length)} onClick={() => {
              setSources([...sources, blank()]);
              setPreview(undefined);
            }}>Add entity inventory</button></div>
            <div className="rp-grid">
              {([0, 1, 2] as const).map((i) => (
                <TextField key={i} label={"Scope " + (i + 1) + " intercompany elimination (tCO₂e)"} type="number" value={eliminations[i]}
                  update={(value) => setEliminations(eliminations.map((prior, index) => index === i ? value : prior) as typeof eliminations)} />
              ))}
            </div>
            <TextField label="Elimination sources and rationale" multiline maxLength={1000} value={basis} update={setBasis} />
          </fieldset>
          <div><Action primary disabled={busy} run={() => run()}>Calculate group inventory</Action></div>
          {preview && (
            <>
              <p>{preview.complete ? display(preview.total) + " tCO₂e group balance." : "At least one entity has missing scope data. Use the reported subtotals and resolve coverage gaps before using a group total."}</p>
              <div className="zg-scroll">
                <table>
                  <caption>Group scope balances</caption>
                  <thead><tr><th>Scope</th><th>Subtotal tCO₂e</th><th>Eliminated tCO₂e</th><th>Balance tCO₂e</th><th>Entities with missing scope</th></tr></thead>
                  <tbody>{preview.scopes.map((row) => (
                    <tr key={row.scope}><td>{row.scope}</td><td>{display(row.subtotal)}</td><td>{display(row.deduction)}</td>
                      <td>{display(row.result)}</td><td>{row.missing}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <div><Action disabled={busy} run={() => run(true)}>Download group inventory draft</Action></div>
            </>
          )}
        </>
      )}
    </section>
  );
}
