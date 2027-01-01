import { useState } from "react";
import { invoke } from "./request";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { factors, fy, precise, sum } from "./model";
import { columnFields, defaults, prepareSourceImport, readSourceCsv, type ImportProfile, type SourceTable } from "./recurringImport";
import type { Workspace } from "./useWorkspace";

const modes = ["utility", "accounting"] as const;
type Mode = (typeof modes)[number];
const storageKey = (w: Workspace, mode: Mode) =>
  "zerograph-import-v1:" + (w.user?.id || "browser") + ":" + w.id + ":" + mode;

function loadProfile(w: Workspace, mode: Mode): ImportProfile {
  const initial = defaults[mode];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(w, mode)) || "null");
    if (!saved) return initial;
    return {
      feed: typeof saved.feed === "string" ? saved.feed : initial.feed,
      factor: typeof saved.factor === "string" ? saved.factor : initial.factor,
      facility: typeof saved.facility === "string" ? saved.facility : initial.facility,
      dateFormat: saved.dateFormat === "dmy" ? "dmy" : "iso",
      columns: Object.fromEntries(columnFields.map(([key]) => [
        key, typeof saved.columns?.[key] === "string" ? saved.columns[key] : initial.columns[key],
      ])) as ImportProfile["columns"],
    };
  } catch {
    return initial;
  }
}

export function RecurringImport({ w }: { w: Workspace }) {
  const [mode, setMode] = useState<Mode>("utility");
  const [profile, setProfile] = useState(() => loadProfile(w, "utility"));
  const [billId, setBillId] = useState("");
  const [table, setTable] = useState<SourceTable>();
  const [review, setReview] = useState<Awaited<ReturnType<typeof prepareSourceImport>>>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();
  const catalog = factors(w.year).filter((factor) => factor.rate !== null);
  const factor = catalog.find((entry) => entry.key === profile.factor);

  function revise(patch: Partial<ImportProfile>) {
    setProfile({ ...profile, ...patch });
    setConfirmed(false);
    setReview(undefined);
    setError("");
    setNotice("");
  }

  async function check(save = false) {
    if (!table || !confirmed || !w.canEdit) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await prepareSourceImport(table, profile, w.id, w.year, w.rows);
      setReview(result);
      if (save && result.drafts.length) {
        await w.save(result.drafts);
        toast.success(result.drafts.length + " source activities imported");
        navigate(w.link("/activity"));
      }
    } catch (e) {
      setReview(undefined);
      setError(e instanceof Error ? e.message : "Could not prepare this import.");
    } finally {
      setBusy(false);
    }
  }

  async function loadZohoBill() {
    if (!w.canEdit || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error } = await invoke("zoho-bill", { body: { organizationId: w.id, billId: billId.trim() } });
      if (error) {
        const message = await error.context.json().catch(() => null);
        throw Error(message?.error || "Could not load the Zoho Books bill.");
      }
      setConfirmed(false);
      setReview(undefined);
      setTable({ header: data.header, rows: data.rows });
      setProfile({
        ...defaults.accounting,
        feed: "zoho-books",
        columns: { ...defaults.accounting.columns, reference: "bill id", line: "line id" },
      });
      setNotice(data.rows.length + " lines loaded. Review the units, activity factor and facility." +
        (data.omitted ? " " + data.omitted + " lines lacked usable physical quantities." : ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read the Zoho Books bill.");
    } finally {
      setBusy(false);
    }
  }

  function saveMapping() {
    if (!profile.feed.trim() || !factor || !profile.columns.reference || !profile.columns.start || !profile.columns.quantity) {
      setError("Choose the feed, activity, reference, date and quantity mapping before saving.");
      return;
    }
    setError("");
    try {
      localStorage.setItem(storageKey(w, mode), JSON.stringify(profile));
      setNotice("Mapping saved in this browser.");
    } catch {
      setError("Browser storage is unavailable. This file can still be imported.");
    }
  }

  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Recurring accounting and utility imports</h2>
      <p>
        Map a utility meter or accounting export, such as a bills CSV with item quantities.
        Import physical quantities for {fy(w.year)} as drafts. Save one reusable mapping per source type on this device.
      </p>
      <div className="zg-columns">
        <label className="zg-label">
          Source type
          <select disabled={busy} value={mode} onChange={(e) => {
            const next = e.target.value as Mode;
            setMode(next);
            setProfile(loadProfile(w, next));
            setTable(undefined);
            setReview(undefined);
            setConfirmed(false);
            setError("");
            setNotice("");
          }}>
            <option value="utility">Utility and meter export</option>
            <option value="accounting">Accounting export with physical quantities</option>
          </select>
        </label>
        <label className="zg-label">
          Accounting or utility CSV
          <input type="file" accept=".csv,text/csv" disabled={busy || !w.canEdit} onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setBusy(true);
            setTable(undefined);
            setReview(undefined);
            setConfirmed(false);
            setError("");
            setNotice("");
            try {
              if (file.size > 1_000_000) throw Error("Use a CSV file up to 1 MB.");
              const parsed = readSourceCsv(await file.text());
              setTable(parsed);
              setNotice(parsed.rows.length + " source rows loaded. Check the mapping before previewing.");
            } catch (e) {
              setError(e instanceof Error ? e.message : "Could not read the CSV.");
            } finally {
              setBusy(false);
            }
          }} />
        </label>
      </div>
      {mode === "accounting" && w.canEdit && (
        <details className="rp-item zg-stack">
          <summary>Load a bill from Zoho Books India</summary>
          <p>Use the bill ID from the connected organization. The preview uses item names, line references, dates, quantities and units.</p>
          <label className="zg-label">Zoho Books bill ID
            <input inputMode="numeric" maxLength={30} value={billId} onChange={(event) => setBillId(event.target.value)} />
          </label>
          <div><button className="zg-btn" type="button" disabled={busy || !/^\d{1,30}$/.test(billId.trim())}
            onClick={loadZohoBill}>Load Zoho bill</button></div>
        </details>
      )}
      {table && (
        <>
          <div className="zg-columns">
            <label className="zg-label">
              Feed name
              <input disabled={busy} maxLength={40} value={profile.feed}
                onChange={(e) => revise({ feed: e.target.value })} />
            </label>
            <label className="zg-label">
              Activity for this feed
              <select disabled={busy} value={profile.factor} onChange={(e) => revise({ factor: e.target.value })}>
                <option value="">Choose an activity</option>
                {catalog.map((entry) => <option key={entry.key} value={entry.key}>{entry.label} ({entry.unit})</option>)}
              </select>
            </label>
            <label className="zg-label">
              Source date format
              <select disabled={busy} value={profile.dateFormat}
                onChange={(e) => revise({ dateFormat: e.target.value === "dmy" ? "dmy" : "iso" })}>
                <option value="iso">YYYY-MM-DD</option>
                <option value="dmy">DD/MM/YYYY or DD-MM-YYYY</option>
              </select>
            </label>
            <label className="zg-label">
              Fixed facility (optional when mapped)
              <input disabled={busy} maxLength={80} value={profile.facility}
                onChange={(e) => revise({ facility: e.target.value })} />
            </label>
            {columnFields.map(([field, label]) => {
              const saved = profile.columns[field];
              return (
                <label className="zg-label" key={field}>
                  {label}
                  <select disabled={busy} value={saved} onChange={(e) =>
                    revise({ columns: { ...profile.columns, [field]: e.target.value } })}>
                    <option value="">Choose a column</option>
                    {saved && !table.header.includes(saved) && <option value={saved}>{saved} (missing)</option>}
                    {table.header.map((column) => <option key={column}>{column}</option>)}
                  </select>
                </label>
              );
            })}
          </div>
          <p>Reuse the same feed name and references for each upload. For multi-line bills, map a stable line ID from the source. Keep the original file for reporting evidence.</p>
          <label>
            <input type="checkbox" disabled={busy || !factor} checked={confirmed} onChange={(e) => {
              setConfirmed(e.target.checked);
              setReview(undefined);
            }} />
            {" "}I checked that the quantity column contains physical activity in {factor?.unit || "the selected factor unit"}, and that all rows use this activity factor.
          </label>
          <div className="rp-row">
            <button type="button" className="zg-btn" disabled={busy} onClick={saveMapping}>Save import mapping</button>
            <button type="button" className="zg-btn primary" disabled={busy || !confirmed} onClick={() => check()}>Preview source import</button>
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {review && (
        <>
          <p role="status">{review.drafts.length} new drafts · {review.skipped} already imported · {precise(sum(review.drafts) / 1000)} tCO₂e</p>
          {!!review.drafts.length && (
            <>
              <div className="zg-scroll" style={{ maxHeight: 280 }}>
                <table>
                  <caption>Source import preview</caption>
                  <thead><tr><th>Source reference</th><th>Period</th><th>Facility</th><th>Quantity</th></tr></thead>
                  <tbody>{review.drafts.map((row) => (
                    <tr key={row.id}><td>{row.note}</td><td>{row.date}{row.end !== row.date && " – " + row.end}</td>
                      <td>{row.site}</td><td>{row.quantity} {row.factor.unit}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <div><button type="button" disabled={busy || !w.canEdit} className="zg-btn primary"
                onClick={() => check(true)}>Save source drafts</button></div>
            </>
          )}
        </>
      )}
    </section>
  );
}
