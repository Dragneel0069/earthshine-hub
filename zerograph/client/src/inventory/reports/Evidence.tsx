import { useState } from "react";
import {
  attachment,
  category,
  fmt,
  isProxy,
  retrieve,
  type Entry,
  type Pack,
} from "./api";
import { Action, Category, Upload } from "./Shared";
import { toast } from "sonner";
export function Evidence({
  pack,
  refData,
  save,
}: {
  pack: Pack;
  refData: Record<string, unknown>;
  save?: (data: Record<string, unknown>) => Promise<void>;
}) {
  const [q, search] = useState(""),
    [needs, filter] = useState(false),
    [id, choose] = useState("");
  const rows = pack.rows.filter(
    (r) =>
      (!needs || !r.proof) &&
      [r.site, r.date, r.factor.label, r.note]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const r = rows.find((r) => r.id === id) || rows[0];
  return (
    <div className="zg-stack">
      <div className="zg-card zg-pad zg-stack">
        <h2>Activity evidence</h2>
        <p>
          Link each activity to a source document or explain an estimate.
          Editing the activity requires fresh evidence. Issued versions keep
          their original supporting files.
        </p>
        <div className="rp-row">
          <input
            className="zg-search"
            placeholder="Search facility, source or date"
            aria-label="Search evidence"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={needs}
              onChange={(e) => filter(e.target.checked)}
            />{" "}
            Missing evidence only
          </label>
        </div>
        {r ? (
          <>
            <label className="zg-label">
              Activity · {rows.length} matches
              <select value={r.id} onChange={(e) => choose(e.target.value)}>
                {rows.map((v, i) => (
                  <option key={v.id} value={v.id}>
                    {i + 1}. {v.date} · {v.site} · {v.factor.label} ·{" "}
                    {fmt(v.quantity)} {v.factor.unit} ·{" "}
                    {v.proof?.kind || "missing"}
                  </option>
                ))}
              </select>
            </label>
            <div className="rp-item">
              <b>
                {fmt(r.quantity, 6)} {r.factor.unit} × {r.factor.rate} ={" "}
                {fmt(r.kg, 6)} kg CO₂e
              </b>
              <p>
                {r.factor.source} {isProxy(r) ? "· Proxy factor" : ""}
              </p>
              <p>{r.note}</p>
            </div>
            {r.proof && (
              <div className="zg-stack">
                <b>Current basis · {r.proof.kind}</b>
                <p>{r.proof.note}</p>
                {r.proof.hash && (
                  <>
                    <p>SHA-256 · {r.proof.hash}</p>
                    <div>
                      <Action run={() => retrieve(refData, r.proof.id)}>
                        Download {r.proof.name}
                      </Action>
                    </div>
                  </>
                )}
              </div>
            )}
            {save ? (
              <Attach key={r.id + (r.proof?.id || "")} row={r} save={save} />
            ) : (
              <p>
                Use an organization workspace with editor access to store
                private documents.
              </p>
            )}
          </>
        ) : (
          <p>No matching activities.</p>
        )}
      </div>
    </div>
  );
}
function Attach({
  row: r,
  save,
}: {
  row: Entry;
  save: (data: Record<string, unknown>) => Promise<void>;
}) {
  const [kind, set] = useState(r.proof?.kind || "primary"),
    [busy, lock] = useState(false);
  return (
    <form
      className="zg-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        lock(true);
        try {
          await save({
            id: r.id,
            updated: r.updated,
            kind,
            category: f.get("category"),
            note: f.get("note"),
            file:
              kind !== "estimate"
                ? await attachment(f.get("attachment") as File)
                : undefined,
          });
        } catch (e) {
          toast.error(e.message);
        } finally {
          lock(false);
        }
      }}
    >
      <label className="zg-label">
        Evidence type
        <select
          value={kind}
          onChange={(e) => set(e.target.value as typeof kind)}
        >
          <option value="primary">
            Primary · invoice, meter reading or receipt
          </option>
          <option value="secondary">Secondary · study or proxy document</option>
          <option value="estimate">Estimate · documented assumption</option>
        </select>
      </label>
      {r.factor.scope === 3 && <Category value={category(r)} />}
      {kind !== "estimate" && <Upload />}
      <label className="zg-label">
        {kind === "estimate"
          ? "Estimation method and reason (at least 10 characters)"
          : "Reference and notes"}
        <textarea
          name="note"
          rows={3}
          defaultValue={r.proof?.note}
          required={kind === "estimate"}
          minLength={kind === "estimate" ? 10 : 0}
          maxLength={1500}
        />
      </label>
      <p>
        Redact unrelated personal details. The register includes filenames and
        notes. Authorized report users and invited auditors can download linked
        files.
      </p>
      <div>
        <button className="zg-btn primary" disabled={busy}>
          {busy ? "Saving…" : r.proof ? "Replace evidence" : "Save evidence"}
        </button>
      </div>
    </form>
  );
}
