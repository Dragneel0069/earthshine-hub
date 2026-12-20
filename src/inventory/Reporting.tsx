import Center from "./reports/Center";
import { WorkspaceLink } from "./WorkspaceLink";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Download,
  FileSpreadsheet,
  FileUp,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { auditCsv, download, parseBatch, template } from "./csv";
import {
  type Item,
  type Summary,
  fy,
  activityCount,
  precise,
  scopes,
  scopeNames,
  sum,
  factors,
  ceaUrl,
  desnzUrl,
} from "./model";
import type { Workspace } from "./useWorkspace";

export function Export({ w, summary: s }: { w: Workspace; summary: Summary }) {
  const [busy, setBusy] = useState(false);
  const base = "ZeroGraph-" + (w.demo ? "DEMO-" : "") + "FY" + w.year;
  if (!w.canExport)
    return <p>Your account needs permission to generate reports.</p>;
  if (!s.rows.length)
    return (
      <p>
        No records for this year. Add an activity or choose another year to
        export.
      </p>
    );
  return (
    <div className="zg-stack">
      <div className="zg-result">
        <h2>{w.name}</h2>
        <p>
          {w.demo ? "Demo data · " : ""}
          {fy(w.year)} · {activityCount(s.rows.length)}
        </p>
        <b>{precise(s.total / 1000)} tCO₂e</b>
      </div>
      <button
        className="zg-btn primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { inventoryPdf } = await import("./pdf");
            await w.verifyExport();
            inventoryPdf(s, w.name, w.demo).save(base + ".pdf");
          } catch {
            toast.error(
              "PDF export failed. Please try again or download the CSV.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <FileText size={17} />
        {busy ? "Preparing…" : "Download PDF"}
      </button>
      <button
        className="zg-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await w.verifyExport();
            download(base + ".csv", auditCsv(s, w.name, w.demo));
          } catch {
            toast.error(
              "Export unavailable. Check your connection and report permission.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <FileSpreadsheet size={17} />
        Download activity CSV
      </button>
      <p>
        Working estimate for internal review. Includes drafts. The CSV preserves
        original text in all scripts. The PDF uses Latin characters.
      </p>
    </div>
  );
}
export function Reports({ w, summary: s }: { w: Workspace; summary: Summary }) {
  const approved = s.rows.filter(
    (r) => r.status === "approved" || r.status === "locked",
  ).length;
  return (
    <Center key={w.id + "-" + w.year} w={w} s={s}>
      <div className="zg-columns">
        <div className="zg-stack">
          <section className="zg-card zg-pad">
            <h2>Carbon footprint report</h2>
            <p>
              1 Apr {s.year} – 31 Mar {s.year + 1} · Gross emissions before
              offsets. A dash means no records were entered.
            </p>
            <div className="zg-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Boundary</th>
                    <th>Activities</th>
                    <th>tCO₂e</th>
                  </tr>
                </thead>
                <tbody>
                  {scopes.map((scope, i) => (
                    <tr key={i}>
                      <td>
                        <b>Scope {scope}</b>
                        <small>{scopeNames[i]}</small>
                      </td>
                      <td>
                        {s.rows.filter((r) => r.factor.scope === scope).length}
                      </td>
                      <td>
                        {s.rows.some((row) => row.factor.scope === scope)
                          ? precise(s.byScope[i] / 1000)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th>Total</th>
                    <th>{s.rows.length}</th>
                    <th>{s.rows.length ? precise(s.total / 1000) : "—"}</th>
                  </tr>
                </tfoot>
              </table>
            </div>
            <WorkspaceLink to="/activity" className="zg-link">
              Review activities <ArrowRight size={16} />
            </WorkspaceLink>
          </section>
          <section className="zg-card zg-pad">
            <h2>Data coverage</h2>
            <p>
              {s.coverage} of 12 months have entries. {approved} of{" "}
              {s.rows.length} records are approved or locked. Rejected records
              are excluded.
            </p>
            <div className="zg-months">
              {s.monthly.map((m) => (
                <div
                  key={m.label}
                  className={m.count ? "filled" : ""}
                  title={activityCount(m.count)}
                >
                  {m.label}
                </div>
              ))}
            </div>
            <p>
              Missing records can understate your footprint. Check each
              facility, source and reporting period before sharing figures.
              These estimates alone do not establish BRSR compliance.
            </p>
            <WorkspaceLink className="zg-link" to="/factors">
              <BookOpen size={16} />
              Check methodology
            </WorkspaceLink>
          </section>
        </div>
        <div className="zg-card zg-pad">
          <h2>Export summary</h2>
          <Export w={w} summary={s} />
        </div>
      </div>
    </Center>
  );
}
export function ImportData({ w }: { w: Workspace }) {
  const [rows, setRows] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  return (
    <div className="zg-columns">
      <div className="zg-card zg-pad zg-stack">
        <h2>Import activities</h2>
        <p>
          Use the template for {fy(w.year)} and replace the two examples with
          your data. Use YYYY-MM-DD dates and the exact activity codes and units
          from the library.
        </p>
        <button
          className="zg-btn"
          onClick={() => download("ZeroGraph-template.csv", template(w.year))}
        >
          <Download size={16} />
          Download CSV template
        </button>
        <label className="zg-drop">
          <FileUp size={26} />
          Choose a CSV file
          <small>Up to 500 rows · 1 MB</small>
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = "";
              setRows([]);
              setError("");
              setBusy(true);
              try {
                if (file.size > 1_000_000) throw Error("File exceeds 1 MB.");
                setRows(parseBatch(await file.text(), w.year, w.rows));
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {!!rows.length && (
          <>
            <div className="zg-result">
              <h2>
                {activityCount(rows.length)} · {precise(sum(rows) / 1000)} tCO₂e
              </h2>
              <p>
                Review before saving to {w.name}
                {w.demo ? " (demo)" : ""}.
              </p>
            </div>
            <div className="zg-scroll" style={{ maxHeight: 235 }}>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Activity</th>
                    <th>Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{r.date}</td>
                      <td>{r.factor.label}</td>
                      <td>
                        {r.quantity} {r.factor.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              disabled={busy || !w.canEdit}
              className="zg-btn primary"
              onClick={async () => {
                setBusy(true);
                try {
                  await w.save(rows);
                  toast.success("Activities imported");
                  navigate(w.link("/activity"));
                } catch (err) {
                  setError(err.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Import {activityCount(rows.length)}
            </button>
          </>
        )}
      </div>
      <aside className="zg-card zg-pad">
        <h2>Activity codes</h2>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Unit</th>
            </tr>
          </thead>
          <tbody>
            {factors(w.year).map((f) => (
              <tr key={f.key}>
                <td>{f.key}</td>
                <td>{f.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <WorkspaceLink to="/factors" className="zg-link">
          Factor library <ArrowRight size={16} />
        </WorkspaceLink>
      </aside>
    </div>
  );
}
export function Factors({ w }: { w: Workspace }) {
  return (
    <div className="zg-stack">
      <section className="zg-card zg-pad">
        <h2>How emissions are calculated</h2>
        <p>
          Multiply the activity quantity by the factor below to get kilograms of
          CO₂ equivalent. Divide by 1,000 for tonnes. Each record keeps its
          factor and source. Totals use unrounded values and the start date of
          each record.
        </p>
        <p>
          Indian grid electricity uses the{" "}
          <a href={ceaUrl} target="_blank" rel="noreferrer">
            CEA v22 weighted average
          </a>{" "}
          including renewable generation, in kg CO₂/kWh. This is a
          location-based CO₂-only estimate. Years after FY 2025–26 use that
          year's value as a proxy.
        </p>
        <p>
          Other defaults are{" "}
          <a href={desnzUrl} target="_blank" rel="noreferrer">
            UK DESNZ 2025 conversion factors
          </a>{" "}
          with row IDs from the flat file. Treat them as proxies outside the UK.
          LPG, waste and paper use tonne factors divided by 1,000 for kg. Air
          travel excludes radiative forcing. Substitute a documented local
          factor when available.
        </p>
      </section>
      <section className="zg-card zg-pad">
        <h2>Factors for {fy(w.year)}</h2>
        <div className="zg-scroll">
          <table>
            <thead>
              <tr>
                <th>Activity</th>
                <th>Scope</th>
                <th>Emissions per unit</th>
                <th>Reference</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {factors(w.year).map((f) => (
                <tr key={f.key}>
                  <td>
                    {f.label}
                    <small>{f.key}</small>
                  </td>
                  <td>
                    <span className={"zg-tag s" + f.scope}>
                      Scope {f.scope}
                    </span>
                  </td>
                  <td>
                    {f.rate ?? "Unavailable"} kg{" "}
                    {f.key === "grid" ? "CO₂" : "CO₂e"}/{f.unit}
                  </td>
                  <td>{f.source}</td>
                  <td>
                    <WorkspaceLink
                      to={"/calculator?factor=" + f.key}
                      className="zg-link"
                    >
                      Use <ArrowRight size={15} />
                    </WorkspaceLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
