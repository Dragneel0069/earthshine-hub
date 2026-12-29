import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Helmet } from "react-helmet-async";
import { FileCheck2, Leaf } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/hooks/useOrganization";
import { VerifyAccount } from "../VerifyAccount";
import { fy } from "../model";
import {
  attachment,
  checkPDF,
  jsonFile,
  lookup,
  reportIdHint,
  reportIdPattern,
  report,
  retrieve,
  type Exchange,
  type Registry,
} from "./api";
import { Action, Category, Frozen, Upload } from "./Shared";
import "./reports.css";
export default function Guest({ inbox = false }: { inbox?: boolean }) {
  const { id } = useParams();
  const title = inbox ? "Partner inbox" : "Check a report";
  return (
    <main className="zg rp rp-guest">
      <Helmet>
        <title>{title} | ZeroGraph</title>
        <meta name="robots" content="noindex,nofollow" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>
      <div className="zg-stack">
        <header className="rp-row">
          <Link className="rp-logo" to="/">
            <Leaf />
            ZeroGraph
          </Link>
          <Link to="/dashboard" className="zg-link">
            Workspace
          </Link>
        </header>
        <h1>{title}</h1>
        {inbox && (
          <Link to="/contact?plan=Verification" className="zg-link">
            Apply as a verification partner
          </Link>
        )}
        {inbox ? <Inbox /> : <Verify key={id} id={id} />}
      </div>
    </main>
  );
}
function Verify({ id }: { id?: string }) {
  const go = useNavigate(),
    [code, set] = useState(id || "");
  const [invalid, setInvalid] = useState(false);
  const current = !!id && code === id;
  const q = useQuery({
    queryKey: ["verify", id],
    queryFn: () => lookup(id!),
    enabled: current && reportIdPattern.test(id),
    networkMode: "always",
    retry: false,
    staleTime: 0,
    refetchInterval: 60000,
  });
  return (
    <>
      <section className="zg-card zg-pad zg-stack">
        <p>
          Look up an issued version. Then choose the original PDF to check the
          signature. Your file stays on this device.
        </p>
        <form
          className="rp-row"
          onSubmit={(e) => {
            e.preventDefault();
            const value = code.trim();
            const link = /^https:\/\/zerograph\.in\/verify\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(value);
            const next = (link?.[1] ?? value).toLowerCase();
            if (!reportIdPattern.test(next)) {
              setInvalid(true);
              return;
            }
            set(next);
            if (next === id) void q.refetch();
            else go("/verify/" + next);
          }}
        >
          <label className="zg-label">
            Report ID
            <input
              value={code}
              onChange={(e) => {
                set(e.target.value);
                setInvalid(false);
              }}
              required
              maxLength={512}
              placeholder="Enter the ID printed on the cover"
            />
          </label>
          <button className="zg-btn primary" type="submit">
            Check registry
          </button>
        </form>
        {invalid || (current && !reportIdPattern.test(id)) ? (
          <p role="alert">{reportIdHint}</p>
        ) : current && q.isFetching ? (
          <p role="status">Checking current status…</p>
        ) : current && q.error ? (
          <p role="alert">{q.error.message}</p>
        ) : null}
      </section>
      {current && q.data && !q.isError && (
        <div hidden={q.isFetching}>
          <Result key={q.data.sha256} record={q.data} />
        </div>
      )}
      <p>
        Only issued versions appear here. Drafts and samples have no registry
        entry. The registry shows the version’s status. Select the original
        PDF to check file integrity. Independent assurance of the underlying
        inventory requires a separate signed opinion.
      </p>
    </>
  );
}
function Result({ record: r }: { record: Registry }) {
  const [match, set] = useState<string>("");
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2 className="rp-row">
        <FileCheck2 />
        {r.status === "issued"
          ? "Current issued version"
          : r.status === "revoked"
            ? "Revoked version"
            : "Superseded version"}
      </h2>
      <p>Report ID · {r.id}</p>
      {r.status !== "issued" && (
        <p role="alert">
          Do not rely on this version as current. Request the latest document
          from the issuer.
        </p>
      )}
      <p>
        {fy(r.year)} · Version {r.version} · Issued {r.issued.slice(0, 10)}
      </p>
      <p>
        {r.assurance === "statement"
          ? "A recognized provider filed a separate unmodified statement. Obtain it to check scope, assurance level and limitations."
          : "No recognized independent assurance statement is recorded here."}
      </p>
      <label className="zg-label">
        Select original PDF to verify
        <input
          type="file"
          accept="application/pdf"
          onChange={async (e) => {
            const input = e.currentTarget;
            const f = input.files[0];
            set("");
            if (!f) return;
            set("checking");
            try {
              const ok = await checkPDF(f, r);
              if (input.files[0] === f) set(ok ? "match" : "different");
            } catch {
              if (input.files[0] === f) set("error");
            }
          }}
        />
      </label>
      {match === "checking" ? (
        <p role="status">Checking the selected PDF…</p>
      ) : match === "match" ? (
        <b role="status">
          Exact PDF match · Valid ZeroGraph signature · {r.status}
        </b>
      ) : match ? (
        <p role="alert">
          {match === "error"
            ? "Could not check this file in your browser."
            : "File mismatch. The selected PDF differs from the registered original."}
        </p>
      ) : (
        <p>The report ID alone does not confirm a file match.</p>
      )}
      <details>
        <summary>Signature details</summary>
        <p>PDF SHA-256 · {r.sha256}</p>
        <p>Inventory SHA-256 · {r.digest}</p>
        <p>
          Detached ECDSA P-256 signature with a per-document public key held in
          this registry.
        </p>
        <button
          className="zg-link"
          onClick={() => jsonFile("signature-" + r.id, r)}
        >
          Download verification record
        </button>
      </details>
    </section>
  );
}
function Inbox() {
  const { user, loading } = useAuth();
  const org = useOrganization();
  const q = useQuery({
    queryKey: ["partner-inbox", user?.id],
    queryFn: () => report<Exchange[]>("inbox"),
    enabled: !!user && !org.loading && !org.verificationRequired,
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
  });
  if (loading || org.loading) return <p>Loading…</p>;
  if (!user)
    return (
      <section className="zg-card zg-pad zg-stack">
        <h2>Invited to contribute?</h2>
        <p>
          Use the invited email address to sign in. After verifying your email,
          return to this page. You do not need to join or create an
          organization.
        </p>
        <div className="rp-row">
          <Link className="zg-btn primary" to="/login">
            Sign in
          </Link>
          <Link className="zg-btn" to="/signup">
            Create account
          </Link>
        </div>
      </section>
    );
  if (org.verificationRequired)
    return (
      <section className="zg-card zg-pad zg-stack">
        <VerifyAccount email={user.email} />
      </section>
    );
  if (q.isError)
    return (
      <p role="alert">Inbox unavailable. Check your connection and sign-in.</p>
    );
  if (!q.data) return <p>Checking invitations…</p>;
  return (
    <>
      <p>
        {user.email} · Only current invitations for this address appear here.
        Responses and documents are visible to the requesting organization.
      </p>
      {!q.data.length && (
        <section className="zg-card zg-pad">
          No open requests for this account.
        </section>
      )}
      {q.data.map((x) => (
        <Ticket key={x.id} x={x} refresh={() => q.refetch()} />
      ))}
    </>
  );
}
function Ticket({
  x,
  refresh,
}: {
  x: Exchange;
  refresh: () => Promise<unknown>;
}) {
  const args = { ticket: x.id };
  const [opinion, set] = useState("findings"),
    [busy, lock] = useState(false),
    [error, warn] = useState("");
  const audit = x.kind === "audit";
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>
        {x.org} · {fy(x.year)}
      </h2>
      <b>
        {audit ? "External review" : "Supplier request"} · {x.topic}
      </b>
      <p>
        For {x.firm} · Access until {x.expires.slice(0, 10)}
      </p>
      {audit && (
        <>
          <p>Report ID · {x.report}</p>
          <div>
            <Action primary run={() => retrieve(args)}>
              Download original PDF
            </Action>
          </div>
          <Frozen args={args} />
        </>
      )}
      {x.submitted ? (
        <p>
          Response submitted {x.submitted.slice(0, 10)}{" "}
          {x.decision &&
            " · " + (x.decision === "accept" ? "Accepted" : "Declined")}
        </p>
      ) : (
        <form
          className="zg-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            lock(true);
            warn("");
            try {
              const f = new FormData(e.currentTarget);
              const file = await attachment(f.get("attachment") as File);
              f.delete("attachment");
              await report("respond", {
                ...args,
                file,
                response: Object.fromEntries(f),
              });
              await refresh();
            } catch (e) {
              warn(e.message);
            } finally {
              lock(false);
            }
          }}
        >
          {audit ? (
            <>
              <label className="zg-label">
                Review outcome
                <select
                  value={opinion}
                  name="opinion"
                  onChange={(e) => set(e.target.value)}
                >
                  <option value="findings">Review findings only</option>
                  <option value="unmodified">Unmodified conclusion</option>
                  <option value="qualified">Qualified conclusion</option>
                </select>
              </label>
              {opinion !== "findings" && (
                <>
                  <label className="zg-label">
                    Assurance level
                    <select name="level">
                      <option>limited</option>
                      <option>reasonable</option>
                    </select>
                  </label>
                  <label className="zg-label">
                    Scope, criteria and exclusions
                    <textarea required minLength={4} name="criteria" />
                  </label>
                  <p>
                    Attach the signed PDF statement identifying this report and
                    version. Stating an opinion alone does not confer recognized
                    provider status.
                  </p>
                </>
              )}
            </>
          ) : (
            <div className="rp-grid">
              <Category />
              <label className="zg-label">
                Activity date
                <input
                  required
                  type="date"
                  name="date"
                  min={x.year + "-04-01"}
                  max={x.year + 1 + "-03-31"}
                />
              </label>
              {(
                [
                  ["site", "Facility"],
                  ["unit", "Activity unit"],
                  ["source", "Factor source and publication year"],
                  ["quantity", "Quantity"],
                  ["rate", "Factor in kg CO₂e per unit"],
                ] as const
              ).map(([k, v], i) => (
                <label className="zg-label" key={k}>
                  {v}
                  <input
                    required
                    name={k}
                    type={i >= 3 ? "number" : "text"}
                    min={0}
                    step="any"
                    maxLength={k === "unit" ? 40 : k === "site" ? 100 : 300}
                  />
                </label>
              ))}
            </div>
          )}
          <label className="zg-label">
            {audit
              ? "Findings and limitations"
              : "Measurement basis and allocation"}
            <textarea required name="note" minLength={8} maxLength={1400} />
          </label>
          <Upload />
          <label>
            <input type="checkbox" required /> I am authorized to submit this
            response and its attachment. I understand it cannot be edited.
          </label>
          {error && <p role="alert">{error}</p>}
          <div>
            <button className="zg-btn primary" disabled={busy}>
              Submit response
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
