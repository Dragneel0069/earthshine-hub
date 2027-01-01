import { useState } from "react";
import { saveBlob, type Exchange } from "./api";
import { followUpStatus, needsFollowUp, pendingSuppliers, supplierCalendar, supplierReminderDraft } from "./supplierFollowUps";
import { Action } from "./Shared";

const expiryFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric",
  hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata", timeZoneName: "short",
});

export function SupplierFollowUps({
  requests,
  now,
  year,
  verifyExport,
}: {
  requests: Exchange[];
  now: number;
  year: number;
  verifyExport: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<"due" | "all">("due");
  const pending = pendingSuppliers(requests, now);
  const due = pending.filter((request) => needsFollowUp(request, now));
  const visible = filter === "due" ? due : pending;
  const calendar = supplierCalendar(pending, now);
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Supplier follow-ups</h2>
      <p>
        Follow-ups become due after seven days without a response or within three days of expiry.
        Open an email draft to review and send from your mail app, or download upcoming reminders for your calendar.
      </p>
      <div className="rp-row">
        <label className="zg-label">
          Show supplier requests
          <select value={filter} onChange={(event) => setFilter(event.target.value === "all" ? "all" : "due")}>
            <option value="due">Needs follow-up ({due.length})</option>
            <option value="all">All awaiting response ({pending.length})</option>
          </select>
        </label>
        {calendar && (
          <Action run={async () => {
            await verifyExport();
            saveBlob("ZeroGraph-supplier-reminders-FY" + year + ".ics", new Blob([calendar], { type: "text/calendar" }));
          }}>
            Download supplier reminders
          </Action>
        )}
      </div>
      {visible.length ? (
        <div className="zg-scroll">
          <table>
            <caption>Unanswered supplier requests for FY {year}–{year + 1}</caption>
            <thead><tr><th>Supplier and activity</th><th>Status</th><th>Access ends</th><th>Reminder</th></tr></thead>
            <tbody>
              {visible.map((request) => {
                const draft = supplierReminderDraft(request, year);
                return (
                  <tr key={request.id}>
                    <td>{request.firm}<br />{request.topic}</td>
                    <td>{followUpStatus(request, now)}</td>
                    <td>{expiryFormat.format(new Date(request.expires))}</td>
                    <td>{draft ? (
                      <a className="zg-link" href={draft} aria-label={"Open reminder draft for " + request.firm + " · " + request.topic}>
                        Open email draft
                      </a>
                    ) : "Check recipient address"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p>{pending.length ? "No supplier follow-ups are due yet." : "No active supplier requests are awaiting a response."}</p>}
    </section>
  );
}
