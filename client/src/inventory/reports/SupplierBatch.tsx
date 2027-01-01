import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Papa from "papaparse";
import { download } from "../csv";
import { createSupplierRequests, type SupplierInvitation } from "./api";
import { Action } from "./Shared";

function parseInvitations(csv: string): SupplierInvitation[] {
  const { data, errors, meta } = Papa.parse<SupplierInvitation>(csv, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase(),
  });
  if (errors.length || meta.fields?.join(",") !== "email,firm,topic")
    throw Error("Use the CSV template with the email, firm and topic columns.");
  if (!data.length || data.length > 50)
    throw Error("Include between 1 and 50 requests.");
  return data.map((row, index) => {
    const email = row.email.trim().toLowerCase();
    const firm = row.firm.trim();
    const topic = row.topic.trim();
    if (
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      firm.length < 2 || firm.length > 130 ||
      topic.length < 3 || topic.length > 200
    ) throw Error("Check the email, company and activity in entry " + (index + 1) + ".");
    return { email, firm, topic };
  });
}

export function SupplierBatch({ refData }: { refData: Record<string, unknown> }) {
  const query = useQueryClient();
  const [invitations, setInvitations] = useState<SupplierInvitation[]>([]);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>Bulk supplier requests</h2>
      <p>Upload up to 50 supplier requests for the selected year. Review the recipients before creating the batch, then share the partner inbox link with them. Active requests with the same email, company and activity are counted once.</p>
      <div className="rp-row">
        <button type="button" className="zg-btn" onClick={() => download(
          "supplier-request-template.csv", "email,firm,topic\r\n",
        )}>
          Download supplier CSV template
        </button>
        <label className="zg-label">
          Supplier requests CSV
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={loading || busy}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setInvitations([]);
              setNotice("");
              setLoading(true);
              try {
                if (file.size > 90000) throw Error("The CSV must be 90 KB or smaller.");
                setInvitations(parseInvitations(await file.text()));
              } catch (error) {
                setNotice(error instanceof Error ? error.message : "Could not read the CSV.");
              } finally {
                setLoading(false);
              }
            }}
          />
        </label>
      </div>
      <div role="status">{notice}</div>
      {!!invitations.length && (
        <>
          <div className="zg-scroll">
            <table>
              <caption>Preview of {invitations.length} requests</caption>
              <thead><tr><th>Email</th><th>Company</th><th>Requested activity</th></tr></thead>
              <tbody>
                {invitations.map(({ email, firm, topic }, index) => (
                  <tr key={index}><td>{email}</td><td>{firm}</td><td>{topic}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <Action primary disabled={loading} run={async () => {
              setBusy(true);
              try {
                const { created, skipped } = await createSupplierRequests(refData, invitations);
                setInvitations([]);
                setNotice(created + " created · " + skipped + " already active.");
                await query.invalidateQueries({ queryKey: ["reporting"] });
              } finally {
                setBusy(false);
              }
            }}>
              Create supplier requests
            </Action>
          </div>
        </>
      )}
    </section>
  );
}
