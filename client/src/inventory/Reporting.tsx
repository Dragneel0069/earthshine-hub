import Papa from "papaparse";
import { extractBill } from "./recognition";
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
  const [language, setLanguage] = useState<import("./regional").Language>("hi");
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
      <label className="zg-label">
        Summary language
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as typeof language)}
        >
          <option value="hi">हिन्दी · Hindi</option>
          <option value="ta">தமிழ் · Tamil</option>
          <option value="bn">বাংলা · Bengali</option>
        </select>
      </label>
      <button
        className="zg-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const { regional } = await import("./regional");
            await w.verifyExport();
            const doc = await regional(s, w.name, w.demo, language);
            doc.save(base + "-draft-" + language + ".pdf");
          } catch {
            toast.error(
              "Could not prepare the translated summary. Check your connection and try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <FileText size={17} />
        Download translated draft
      </button>
      <p>
        Working estimate for internal review. Includes drafts. The CSV preserves
        original text in all scripts. The English PDF uses Latin characters.
        Translated summaries are one-page image PDFs.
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
  const [cells, edit] = useState<string[][]>([]);
  const [scan, toggle] = useState(false);
  const [choices, suggest] = useState<ReturnType<typeof extractBill>>([]);
  const [fileName, nameFile] = useState("");
  const [progress, message] = useState("");
  const titles = ["date", "activity", "quantity", "unit", "facility", "note"];
  function check(values: string[][]) {
    edit(values);
    setRows([]);
    setError("");
    try {
      setRows(parseBatch(Papa.unparse(values), w.year, w.rows));
    } catch (err) {
      setError(err.message);
    }
  }
  function choose(c: ReturnType<typeof extractBill>[number]) {
    check([
      titles,
      ["", c.key, c.quantity, c.unit, "", fileName.slice(0, 160)],
    ]);
  }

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
          Choose CSV or Excel (.xlsx)
          <small>Up to 500 rows · 1 MB</small>
          <input
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            disabled={busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = "";
              setRows([]);
              setError("");
              setBusy(true);
              try {
                edit([]);
                suggest([]);
                toggle(false);
                if (file.size > 1_000_000) throw Error("File exceeds 1 MB.");
                if (/\.xlsx$/i.test(file.name)) {
                  const { sheet } = await import("./readBill");
                  check(await sheet(file));
                } else {
                  const text = await file.text();
                  const parsed = Papa.parse<string[]>(text, {
                    skipEmptyLines: "greedy",
                    delimiter: ",",
                  });
                  if (
                    !parsed.errors.length &&
                    parsed.data.length <= 501 &&
                    parsed.data.every((r) => r.length === 6)
                  )
                    edit(parsed.data);
                  setRows(parseBatch(text, w.year, w.rows));
                }
              } catch (err) {
                setError(err.message);
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
        <p>
          For Excel, use the first worksheet and paste formulas as values. Edit
          any row below and recheck the file before saving.
        </p>
        <button
          className="zg-btn"
          aria-expanded={scan}
          disabled={busy}
          onClick={() => {
            toggle(!scan);
            suggest([]);
            setError("");
            edit([]);
            setRows([]);
          }}
        >
          {scan ? "Close bill reader" : "Read a bill"}
        </button>
        {scan && (
          <div className="launch-info">
            <h3>Check details from a bill</h3>
            <p>
              PDF, PNG or JPEG up to 8 MB. We read up to four text pages or scan
              the first page locally in English. Confirm the billed quantity and
              enter the activity date. Keep the original for Evidence.
            </p>
            <label className="zg-label">
              Bill or invoice
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                disabled={busy}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  e.target.value = "";
                  setBusy(true);
                  message("Reading on this device…");
                  setError("");
                  edit([]);
                  setRows([]);
                  suggest([]);
                  nameFile(f.name);
                  try {
                    const { readBill } = await import("./readBill");
                    const found = extractBill(await readBill(f));
                    suggest(found);
                    if (!found.length)
                      setError(
                        "No supported quantity found. Use the calculator or try a clearer image.",
                      );
                  } catch {
                    setError(
                      "Could not read this file. Try a clear PDF or photo under 8 MB.",
                    );
                  } finally {
                    message("");
                    setBusy(false);
                  }
                }}
              />
            </label>
            {progress && <p role="status">{progress}</p>}
            {choices.map((c) => (
              <div className="launch-info" key={c.key + c.quantity}>
                <p>{c.context}</p>
                <button
                  className="zg-btn"
                  disabled={busy}
                  onClick={() => choose(c)}
                >
                  Use {c.quantity} {c.unit} · {c.key}
                </button>
              </div>
            ))}
          </div>
        )}
        {!!cells.length &&
          cells.length <= 501 &&
          cells.every((r) => r.length === 6) && (
            <details
              key={fileName + cells.length}
              className="launch-info"
              open={!!error || scan || undefined}
            >
              <summary>Review and correct rows</summary>
              <div className="zg-scroll" style={{ maxHeight: 290 }}>
                <table className="launch-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      {titles.map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cells.map((r, i) => (
                      <tr
                        key={i}
                        className={
                          error.startsWith("Row " + (i + 1) + " ")
                            ? "error"
                            : ""
                        }
                      >
                        <td>{i + 1}</td>
                        {r.map((v, j) => (
                          <td key={j}>
                            <input
                              disabled={busy}
                              aria-label={"Row " + (i + 1) + " " + titles[j]}
                              value={v}
                              type={i && j === 0 ? "date" : "text"}
                              onChange={(e) => {
                                const next = cells.slice();
                                next[i] = r.slice();
                                next[i][j] = e.target.value;
                                edit(next);
                                setRows([]);
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="zg-btn"
                disabled={busy}
                onClick={() => check(cells)}
              >
                Check edited rows
              </button>
            </details>
          )}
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
          <strong>Stationary generation</strong> For power generation, CEA v22
          Appendix B gives CO₂ factors including oxidation. Enter the fuel’s
          gross energy input in GJ on a gross calorific value (GCV) basis. Do
          not enter electrical output or count the same fuel in litres as well.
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
                    {f.source.startsWith("CEA India v22") ? "CO₂" : "CO₂e"}/
                    {f.unit}
                  </td>
                  <td>{f.source}</td>
                  <td>
                    <WorkspaceLink
                      to={`/calculator?factor=${f.key}&year=${w.year}`}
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
