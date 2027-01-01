import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { issue, retrieve, type Meta, type Exchange } from "./api";
import { Action, Frozen } from "./Shared";
import { SupplierBatch } from "./SupplierBatch";
type Props = {
  refData: Record<string, unknown>;
  admin: boolean;
  mutate: (task: string, args?: Record<string, unknown>) => Promise<void>;
  versions: Meta[];
};
export function Review({
  refData,
  admin,
  mutate,
  versions,
  errors,
}: { errors: string[] } & Props) {
  const pending = versions.some((v) => v.state === "review");
  return (
    <div className="zg-stack">
      <section className="zg-stack zg-card zg-pad">
        <h2>Submit a frozen version</h2>
        <p>
          An editor should submit the inventory. A different administrator must
          review the evidence and approve it. Invite an editor from Settings if
          you are the only administrator. Any subsequent change to the inputs
          requires a new review. The signing service accepts up to 1,500
          activities and a 4 MiB PDF.
        </p>
        {errors.length > 0 && (
          <ul className="rp-list">
            {errors.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
        <p>
          The PDF includes the preparer and approver email addresses, activity
          notes and evidence references. Check for confidential information
          before submission.
        </p>
        <div>
          <Action
            primary
            disabled={pending || !!errors.length}
            run={() => mutate("submit")}
          >
            {pending ? "Awaiting review" : "Submit for approval"}
          </Action>
        </div>
      </section>
      {versions.map((v) => (
        <Version key={v.id + v.state} {...{ v, refData, admin, mutate }} />
      ))}
    </div>
  );
}
function Version({
  v,
  admin,
  mutate,
  refData,
}: { v: Meta } & Omit<Props, "versions">) {
  const [ok, set] = useState(false),
    [reason, why] = useState("");
  const ref = { ...refData, id: v.id };
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>
        Version {v.version} ·{" "}
        {v.state === "review" ? "Awaiting approval" : v.state}
      </h2>
      <p>
        {v.id} · Submitted {v.submitted.slice(0, 10)} by {v.maker}
        {v.issued &&
          " · Approved " + v.issued.slice(0, 10) + " by " + v.reviewer}
      </p>
      {v.reason && <p>Reason · {v.reason}</p>}
      {v.fileHash && (
        <>
          <p>PDF SHA-256 · {v.fileHash}</p>
          <div className="rp-row">
            <Action primary run={() => retrieve(ref)}>
              Download original PDF
            </Action>
            <Link className="zg-link" to={"/verify/" + v.id}>
              Check status and file
            </Link>
          </div>
        </>
      )}
      <Frozen args={ref}>
        {v.state === "review" && admin && !v.mine && (
          <>
            <label>
              <input
                type="checkbox"
                checked={ok}
                onChange={(e) => set(e.target.checked)}
              />{" "}
              I reviewed the frozen inventory, its boundary, evidence,
              assumptions and exclusions. I accept responsibility for this
              version on behalf of management.
            </label>
            <div>
              <Action
                primary
                disabled={!ok}
                run={async () => {
                  await issue(ref);
                  await mutate("refresh");
                }}
              >
                Approve and issue PDF
              </Action>
            </div>
          </>
        )}
      </Frozen>
      {v.state === "review" && v.mine && (
        <p>Another administrator must approve this version.</p>
      )}
      {admin && ["issued", "review"].includes(v.state) && (
        <details>
          <summary>
            {v.state === "issued"
              ? "Revoke this report"
              : "Return for corrections"}
          </summary>
          <div className="zg-stack">
            <label className="zg-label">
              Reason for decision
              <input
                value={reason}
                maxLength={600}
                onChange={(e) => why(e.target.value)}
              />
            </label>
            <div>
              <Action
                disabled={reason.trim().length < 5}
                run={() =>
                  mutate(v.state === "issued" ? "revoke" : "return", {
                    id: v.id,
                    reason,
                  })
                }
              >
                {v.state === "issued" ? "Confirm revocation" : "Return version"}
              </Action>
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
export function Partners({
  refData,
  mutate,
  admin,
  versions,
  requests,
}: Props & { requests: Exchange[] }) {
  const [kind, set] = useState("supplier"),
    [busy, lock] = useState(false);
  const current = versions.find((v) => v.state === "issued");
  return (
    <div className="zg-stack">
      <section className="zg-card zg-pad zg-stack">
        <h2>Supplier and auditor requests</h2>
        <p>
          Access lasts 30 days and requires the invited email address and a
          verified sign-in outside your organization. Share{" "}
          <Link to="/exchange">zerograph.in/exchange</Link> with the recipient
          yourself. ZeroGraph sends no invitation email.
        </p>
        {admin ? (
          <form
            className="zg-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              lock(true);
              try {
                await mutate("invite", {
                  ...Object.fromEntries(new FormData(form)),
                  kind,
                  id: kind === "audit" ? current?.id : undefined,
                });
                form.reset();
                set("supplier");
              } catch (e) {
                toast.error(e.message);
              } finally {
                lock(false);
              }
            }}
          >
            <div className="rp-grid">
              <label className="zg-label">
                Request type
                <select value={kind} onChange={(e) => set(e.target.value)}>
                  <option value="supplier">Supplier activity</option>
                  <option value="audit">Independent review</option>
                </select>
              </label>
              <label className="zg-label">
                Recipient email
                <input name="email" required type="email" maxLength={254} />
              </label>
              <label className="zg-label">
                External organization
                <input name="firm" required minLength={2} maxLength={130} />
              </label>
              <label className="zg-label">
                {kind === "audit" ? "Engagement scope" : "Requested activity"}
                <input name="topic" minLength={3} maxLength={200} required />
              </label>
            </div>
            {kind === "audit" ? (
              current ? (
                <label>
                  <input type="checkbox" required /> I authorize access to
                  version {current.version}, its original PDF, all included data
                  and linked files. I have checked the recipient and
                  confidentiality terms.
                </label>
              ) : (
                <p>Issue a current report before inviting a reviewer.</p>
              )
            ) : (
              <p>
                Suppliers can submit one response per request. Check its
                quantity, source and calculation before importing it into Scope
                3.
              </p>
            )}
            <div>
              <button
                className="zg-btn primary"
                disabled={busy || (kind === "audit" && !current)}
              >
                Create request
              </button>
            </div>
          </form>
        ) : (
          <p>
            Only administrators can invite partners or decide on submissions.
          </p>
        )}
        <p>
          Review the provider’s independence, credentials, scope and signed
          statement. An invitation alone never establishes independent
          assurance.
        </p>
      </section>
      {admin && <SupplierBatch refData={refData} />}
      {requests.map((x) => {
        const r = x.response,
          active =
            !x.revoked &&
            new Date(x.expires) > new Date() &&
            (!x.report || current?.id === x.report);
        return (
          <section key={x.id} className="zg-card zg-pad zg-stack">
            <h2>
              {x.firm} · {x.kind === "audit" ? "Review" : "Supplier"} ·{" "}
              {x.topic}
            </h2>
            <p>
              {x.recipient} · {x.report && "Report " + x.report + " · "}
              {x.revoked
                ? "Withdrawn"
                : active
                  ? "Access until " + x.expires.slice(0, 10)
                  : "Access ended"}
            </p>
            {r && (
              <>
                <p>
                  {x.kind === "supplier"
                    ? r.date +
                      " · " +
                      r.site +
                      " · Category " +
                      r.category +
                      " · " +
                      r.quantity +
                      " " +
                      r.unit +
                      " × " +
                      r.rate +
                      " kg CO₂e / " +
                      r.unit +
                      " · " +
                      r.source
                    : [r.opinion, r.level, r.criteria]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
                <p>{r.note}</p>
                {x.kind === "audit" && (
                  <b>
                    {r.provider
                      ? [
                          r.provider.body,
                          r.provider.accreditation,
                          r.provider.scope,
                        ].join(" · ")
                      : "Provider accreditation has not been confirmed by ZeroGraph."}
                  </b>
                )}
                <p>SHA-256 · {r.file.hash}</p>
                <div>
                  <Action run={() => retrieve(refData, r.file.id)}>
                    Download response document
                  </Action>
                </div>
              </>
            )}
            <div className="rp-row">
              {x.decision ? (
                <b>
                  {x.decision === "accept"
                    ? "Imported into Scope 3"
                    : "Declined"}
                </b>
              ) : (
                admin &&
                r &&
                x.kind === "supplier" &&
                !x.revoked && (
                  <>
                    <Action primary run={() => mutate("accept", { id: x.id })}>
                      Import into Scope 3
                    </Action>
                    <Action run={() => mutate("decline", { id: x.id })}>
                      Decline
                    </Action>
                  </>
                )
              )}
              {admin && !x.revoked && (
                <Action run={() => mutate("withdraw", { id: x.id })}>
                  Withdraw request
                </Action>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
