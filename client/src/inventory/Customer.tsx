import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { type Workspace } from "./useWorkspace";
import {
  type Summary,
  type Item,
  fy,
  change,
  precise,
  summarize,
  calculate,
  activityCount,
} from "./model";
import { type Pack, blank, jsonFile, saveBlob } from "./reports/api";
import { Action } from "./reports/Shared";
import { WorkspaceLink } from "./WorkspaceLink";
import {
  workspaceAction,
  call,
  countView,
  money,
  dateInIndia,
  type Ticket,
  type Settings,
  type Receipt,
  type Archive,
} from "./operations";
import "./launch.css";
import { useEffect } from "react";

export function Access({ w }: { w: Workspace }) {
  const p = w.access;
  useEffect(() => {
    if (w.demo) countView("demo");
  }, [w.demo]);
  if (!w.cloud) return null;
  if (!p || w.accessError)
    return (
      <p className="launch-session warn">
        Plan check unavailable. Refresh to resume editing.
      </p>
    );
  const label = {
    trial: "Business trial",
    active: "Business",
    ending: "Renewal off",
    expired: "Read-only",
  }[p.state];
  return (
    <div className={"launch-session" + (p.state === "expired" ? " warn" : "")}>
      <span>
        <b>{label}</b>{" "}
        {p.state === "expired"
          ? "· Your records and downloads remain available. Renew to edit."
          : "· Through " + dateInIndia(p.until)}{" "}
        {p.state === "trial" ? "· No automatic charge." : ""}
      </span>
      {p.reminder && (
        <WorkspaceLink to="/reports">
          Review{" "}
          {new Date(p.reminder).toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric",
          })}{" "}
          records
        </WorkspaceLink>
      )}
      {w.role === "admin" && (
        <Link className="zg-link" to="/billing">
          Business billing
        </Link>
      )}
    </div>
  );
}

export function Start({ w, s }: { w: Workspace; s: Summary }) {
  if (w.demo || s.rows.length || !w.canEdit) return null;
  return (
    <section className="zg-card zg-pad launch-info">
      <h2>Start with one electricity bill</h2>
      <p>
        {w.cloud
          ? "Invite an editor under Settings. A second person must approve a submitted inventory."
          : "Entries stay in this browser. Back up your work in Settings before clearing browser data."}
      </p>
      <div className="launch-steps">
        <WorkspaceLink to="/data-import">
          <b>01 · Read a bill</b>
          <small>Choose a PDF or photo and check the suggested quantity.</small>
        </WorkspaceLink>
        <WorkspaceLink to="/calculator">
          <b>02 · Check the estimate</b>
          <small>Review the date, facility and rate before saving.</small>
        </WorkspaceLink>
        <WorkspaceLink to="/reports">
          <b>03 · Prepare a report</b>
          <small>Check gaps, add evidence and download a draft.</small>
        </WorkspaceLink>
      </div>
    </section>
  );
}
export function Sites({ s, prev }: { s: Summary; prev: Summary }) {
  const [unit, setUnit] = useState("absolute");
  if (!s.rows.length) return null;
  const normal = (r: Item) => r.site.trim().toLowerCase();
  const list = new Map(
    s.rows.map((r) => [normal(r), r.site.trim() || "Unassigned"]),
  );
  const total = (n: number) => precise(n / 1000);
  return (
    <section className="zg-card zg-pad launch-info">
      <div className="launch-line">
        <h2>Facility comparison</h2>
        <label className="zg-label">
          Measure
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="absolute">Total emissions</option>
            <option value="monthly">Per recorded month</option>
          </select>
        </label>
      </div>
      <div className="zg-scroll">
        <table>
          <thead>
            <tr>
              <th>Facility</th>
              <th>Coverage</th>
              <th>{fy(s.year)}</th>
              <th>{fy(prev.year)}</th>
              <th>Change</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(list).map(([key, label]) => {
              const site = (x: Summary) =>
                summarize(
                  x.rows.filter((r) => normal(r) === key),
                  x.year,
                );
              const now = site(s),
                before = site(prev),
                delta = change(now, before);
              const display = (x: Summary) =>
                x.coverage
                  ? total(x.total / (unit === "monthly" ? x.coverage : 1))
                  : "—";
              return (
                <tr key={key}>
                  <td>{label}</td>
                  <td>{now.coverage} / 12</td>
                  <td>{display(now)}</td>
                  <td>{display(before)}</td>
                  <td>{delta === null ? "—" : delta.toFixed(1) + "%"}</td>
                  <td>
                    {s.total
                      ? ((now.total / s.total) * 100).toFixed(1) + "%"
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        Figures in tCO₂e{unit === "monthly" ? " per month with entries" : ""}.
        Share uses the full recorded total. Change requires matching sources and
        12 months in both years. Different site sizes can affect comparisons.
      </p>
    </section>
  );
}

function calendar() {
  const n = new Date(),
    date = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1))
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "");
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ZeroGraph//Inventory review//EN",
    "BEGIN:VEVENT",
    "UID:monthly-activity-review@zerograph.in",
    "DTSTAMP:" + n.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
    "DTSTART;VALUE=DATE:" + date,
    "RRULE:FREQ=MONTHLY;BYMONTHDAY=1",
    "SUMMARY:Check last month's electricity and fuel records",
    "URL:https://zerograph.in/dashboard",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  saveBlob(
    "ZeroGraph-monthly-review.ics",
    new Blob([text], { type: "text/calendar" }),
  );
}
export function Calendar() {
  return (
    <button className="zg-link" onClick={calendar}>
      Download monthly calendar reminder
    </button>
  );
}

function payment(r: Receipt) {
  const text = [
    "ZeroGraph Business • Payment receipt",
    "Razorpay payment " + r.payment_id,
    dateInIndia(r.issued),
    "Amount " + money(r.amount / 100),
    "Refunded " + money(r.refunded / 100),
    "Net " + money((r.amount - r.refunded) / 100),
    "Payment acknowledgement only. A GST tax invoice requires seller and tax details.",
  ].join("\n");
  saveBlob(
    "ZeroGraph-" + r.payment_id + ".txt",
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
}
export function CloudSettings({ w }: { w: Workspace }) {
  const load = () => workspaceAction<Settings>("settings", w.id);
  const q = useQuery({
    queryKey: ["settings", w.user.id, w.id],
    queryFn: load,
    retry: false,
    gcTime: 0,
  });
  const data = q.data;
  const [busy, lock] = useState(false);
  async function exportCopy(row: Archive, format: "json" | "pdf" | "recovery") {
    const pack = await workspaceAction<Pack>("read", w.id, { id: row.id });
    if (format === "pdf") {
      const { documentPdf } = await import("./reports/document");
      documentPdf({
        ...pack,
        profile: pack.profile || { ...blank(pack.year), legal: pack.org },
      }).save("ZeroGraph-" + row.run_date + "-draft.pdf");
    } else if (format === "json") jsonFile(row.run_date + "-archive", pack);
    else {
      // A recovery copy never restores permissions, approval, evidence or original IDs.
      const rows = pack.rows.map((r) => ({
        id: r.id,
        date: r.date,
        end: r.end || r.date,
        site: r.site || "",
        note: r.note || "",
        quantity: r.quantity,
        factor: r.factor,
        kg: calculate(r.quantity, r.factor.rate),
        status: "draft",
      }));
      jsonFile(row.run_date + "-recovery", {
        version: 1,
        name: pack.org,
        rows,
      });
    }
  }
  if (q.isError)
    return (
      <section className="zg-card zg-pad">
        <p role="alert">Cloud settings unavailable.</p>
        <button className="zg-link" onClick={() => q.refetch()}>
          Retry
        </button>
      </section>
    );
  if (!data) return <p>Checking cloud settings…</p>;
  return (
    <section className="zg-card zg-pad launch-info">
      <h2>Schedules and recovery</h2>
      <form
        className="launch-info"
        key={w.id}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          lock(true);
          try {
            await workspaceAction("schedule", w.id, {
              reminder: form.has("reminder"),
              schedule: form.has("schedule"),
            });
            await q.refetch();
            toast.success("Schedule saved");
          } catch (err) {
            toast.error(err.message);
          } finally {
            lock(false);
          }
        }}
      >
        <label className="launch-check">
          <input
            type="checkbox"
            name="reminder"
            defaultChecked={data.rules?.reminder}
          />
          Monthly reminder inside the workspace
        </label>
        <label className="launch-check">
          <input
            type="checkbox"
            name="schedule"
            defaultChecked={data.rules?.schedule}
          />
          Create a monthly inventory draft
        </label>
        <p>
          Monthly drafts capture the previous month’s financial year on the
          first daily run after activation. Generate the PDF from the saved data
          below.
        </p>
        <button className="zg-btn" disabled={busy || !w.canEdit}>
          Save schedule
        </button>
      </form>
      <Calendar />
      <div className="launch-panel launch-info">
        <h3>Recovery copies</h3>
        <p>
          Daily copies cover activities, factors and report settings in the same
          database. Recovery files restore activities as drafts in a separate
          browser workspace. Attachments, roles and approvals stay in the
          original organization.
        </p>
        <Action
          run={async () => {
            await workspaceAction("snapshot", w.id, { year: w.year });
            await q.refetch();
            toast.success("Today’s recovery copy is available");
          }}
        >
          Save recovery copy
        </Action>
        {data.copies.map((row) => (
          <details key={row.id}>
            <summary>
              {row.kind} · {row.run_date} · {fy(row.fy)} ·{" "}
              {activityCount(row.activities)}
            </summary>
            <div className="launch-actions">
              <Action run={() => exportCopy(row, "recovery")}>
                Recovery JSON
              </Action>
              <Action run={() => exportCopy(row, "json")}>Archive JSON</Action>
              <Action run={() => exportCopy(row, "pdf")}>Draft PDF</Action>
            </div>
          </details>
        ))}
      </div>
      <div className="launch-panel launch-info">
        <h3>Payment history</h3>
        {!data.receipts.length && (
          <p>
            No synced payments. Open Business billing and refresh after payment.
          </p>
        )}
        {data.receipts.map((r) => (
          <div key={r.payment_id} className="launch-info">
            <span>
              {dateInIndia(r.issued)} · {money(r.amount / 100)} · Refunded{" "}
              {money(r.refunded / 100)}
            </span>
            <button className="zg-link" onClick={() => payment(r)}>
              Download receipt
            </button>
            {r.provider_invoice &&
              /^https:\/\/rzp\.io\//.test(r.provider_invoice) && (
                <a
                  className="zg-link"
                  href={r.provider_invoice}
                  rel="noreferrer"
                  target="_blank"
                >
                  Provider invoice
                </a>
              )}
          </div>
        ))}
      </div>
    </section>
  );
}
export function Help({ w }: { w: Workspace }) {
  const [busy, lock] = useState(false);
  const history = useQuery({
    queryKey: ["support", w.user?.id],
    queryFn: () => workspaceAction<Ticket[]>("support", null),
    enabled: w.cloud,
    retry: false,
    gcTime: 0,
  });
  return (
    <section className="zg-card zg-pad launch-info">
      <h2>Support requests</h2>
      <p>Describe the issue without passwords, bills or personal records.</p>
      {!w.cloud ? (
        <Link to="/contact" className="zg-btn">
          Submit an enquiry
        </Link>
      ) : (
        <>
          <form
            className="launch-info"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fields = new FormData(form);
              lock(true);
              try {
                await call("zg_contact", {
                  customer: w.user.email.slice(0, 100),
                  reply_to: w.user.email,
                  company: w.name,
                  topic: fields.get("topic"),
                  message: fields.get("message"),
                });
                form.reset();
                await history.refetch();
                toast.success("Request received");
              } catch (err) {
                toast.error(err.message);
              } finally {
                lock(false);
              }
            }}
          >
            <label className="zg-label">
              Topic
              <select name="topic">
                {[
                  "Account access",
                  "Import",
                  "Reports",
                  "Billing",
                  "Recovery",
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="zg-label">
              Your question
              <textarea
                className="launch-input"
                name="message"
                minLength={5}
                maxLength={1800}
                required
              />
            </label>
            <button className="zg-btn primary" disabled={busy}>
              Send request
            </button>
          </form>
          <div className="launch-line">
            <h3>My requests</h3>
            <button className="zg-link" onClick={() => history.refetch()}>
              Refresh requests
            </button>
          </div>
          {history.isError ? (
            <p role="alert">Could not load requests.</p>
          ) : (
            history.data?.map((t) => (
              <div className="launch-panel" key={t.id}>
                <b>
                  {t.topic} · {t.phase}
                </b>
                <p>{t.body}</p>
                {t.reply && <p>ZeroGraph · {t.reply}</p>}
              </div>
            ))
          )}
        </>
      )}
    </section>
  );
}
