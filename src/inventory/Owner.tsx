import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import {
  call,
  money,
  ownerProfile,
  dateInIndia,
  type Ticket,
  type Fields,
} from "./operations";
import { ownerName } from "@/lib/contact";
import "./launch.css";

type Line = Record<string, string | number | boolean>;
type Office = {
  stats: Record<string, number>;
  traffic: Record<string, number>;
  tickets: Ticket[];
  accounts: {
    name: string;
    members: number;
    created_at: string;
    plan: { state: string; until: string };
  }[];
  subscriptions: Line[];
  payments: Line[];
  alerts: Line[];
  actions: Line[];
  audit: Line[];
  reviews: Line[];
  partners: Line[];
};
const tabs = [
  "Overview",
  "Organizations",
  "Billing",
  "Inbox",
  "Verification",
  "Reviews",
  "Activity",
];
function Table({
  title,
  rows,
  cols,
}: {
  title: string;
  rows: Line[];
  cols: string[];
}) {
  return (
    <section className="zg-card zg-pad zg-stack">
      <h2>{title}</h2>
      {!rows.length ? (
        <p>No records yet.</p>
      ) : (
        <div className="zg-scroll">
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c}>{c.replace(/_/g, " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {cols.map((c) => (
                    <td key={c}>
                      {r[c] == null
                        ? "—"
                        : c === "amount" || c === "refunded"
                          ? money(+r[c] / 100)
                          : String(r[c]).replace(/T\d\d:\d\d:\d\d.*Z?$/, "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
function Field({
  title,
  name,
  type = "text",
  max = 150,
}: {
  title: string;
  name: string;
  type?: string;
  max?: number;
}) {
  return (
    <label className="zg-label">
      {title}
      <input required type={type} name={name} maxLength={max} />
    </label>
  );
}
function OfficeView({ id }: { id: string }) {
  const [tab, setTab] = useState(tabs[0]),
    [busy, setBusy] = useState(false),
    [search, find] = useState("");
  const command = (op: string, params: Fields = {}) =>
    call<Office>("zg_operations", { op, params });
  const query = useQuery({
    queryKey: ["owner", id],
    queryFn: async () => {
      const profile = await ownerProfile();
      if (!profile) return null;
      return { profile, office: await command("load") };
    },
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
    networkMode: "always",
  });
  const data = query.data?.office;
  async function act(op: string, params: Fields, form?: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    try {
      await command(op, params);
      await query.refetch();
      if (op !== "ticket") form?.reset();
      toast.success("Saved");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }
  function formFor(op: string) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      void act(op, Object.fromEntries(new FormData(form)) as Fields, form);
    };
  }
  if (query.isPending) return <p>Checking access…</p>;
  if (query.isError || !data)
    return (
      <section className="zg-card zg-pad zg-stack">
        <h2>Owner access required</h2>
        <p role="alert">
          Sign in with the designated owner’s Google account. This page is
          private.
        </p>
        <button className="zg-btn" onClick={() => query.refetch()}>
          Retry
        </button>
      </section>
    );
  const s = data.stats;
  const metrics = [
    ["Registered users", s.users],
    ["Organizations", s.organizations],
    ["Paid periods", s.active],
    ["Monthly recurring revenue", money(s.mrr)],
    ["Ending or closed", s.ended],
    ["Payments to check", s.attention],
    ["Refunded", money(s.refunds / 100)],
    ["Reports issued", s.issued],
    ["Current reports", s.published],
    ["Independent statements", s.statements],
    ["Public enquiries", s.leads],
    ["Enquiries won", s.won],
    [
      "Enquiry conversion",
      s.leads ? ((100 * s.won) / s.leads).toFixed(1) + "%" : "—",
    ],
  ];
  const matches = (line: string) =>
    line.toLowerCase().includes(search.toLowerCase().trim());
  return (
    <>
      <p className="launch-owner">
        <strong>{query.data.profile.name}</strong> · Owner ·{" "}
        {query.data.profile.email}
      </p>
      <div className="zg-between">
        <nav className="launch-tabs" aria-label="Business operations">
          {tabs.map((t) => (
            <button
              key={t}
              className={tab === t ? "zg-btn primary" : "zg-btn"}
              aria-pressed={tab === t}
              onClick={() => {
                find("");
                setTab(t);
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <button
          className="zg-link"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          Refresh
        </button>
      </div>
      {tab === "Overview" && (
        <>
          <div className="launch-stats">
            {metrics.map(([title, n]) => (
              <div className="zg-card zg-pad" key={title}>
                <small>{title}</small>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <p>
            Recurring revenue includes active mandates at the last provider
            check. Annual amounts are divided by 12. Ending plans are excluded.
            Review stale records in Billing.
          </p>
          <Table
            title="Page views · last 30 days"
            cols={["page", "views"]}
            rows={Object.entries(data.traffic).map(([page, views]) => ({
              page,
              views,
            }))}
          />
          <p>
            Views are aggregate events, including repeat visits. Conversion uses
            public enquiries marked won.
          </p>
        </>
      )}
      {["Organizations", "Inbox"].includes(tab) && (
        <label className="zg-label">
          Search {tab.toLowerCase()}
          <input
            type="search"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </label>
      )}
      {tab === "Organizations" && (
        <Table
          title="Newest organizations"
          rows={data.accounts
            .filter((a) => matches(a.name))
            .map((a) => ({
              name: a.name,
              created: a.created_at,
              members: a.members,
              access: a.plan.state,
              until: dateInIndia(a.plan.until),
            }))}
          cols={["name", "created", "members", "access", "until"]}
        />
      )}
      {tab === "Billing" && (
        <>
          <Table
            title="Subscriptions"
            rows={data.subscriptions}
            cols={[
              "name",
              "cadence",
              "provider_state",
              "paid_until",
              "cancel_requested_at",
              "closed_at",
              "checked_at",
            ]}
          />
          <Table
            title="Transactions and refunds"
            rows={data.payments}
            cols={["name", "payment_id", "issued", "amount", "refunded"]}
          />
          <p>
            Use the merchant dashboard for settlements and refunds. The amounts
            here reflect synced provider records.
          </p>
        </>
      )}
      {tab === "Inbox" && (
        <>
          <p>
            Replies to signed-in customers appear under Help &amp; support. For
            public enquiries, prepare a reply using your email app.
          </p>
          {data.tickets.length === 0 && <p>No requests yet.</p>}
          {data.tickets
            .filter((t) =>
              matches(
                [t.id, t.company, t.email, t.topic, t.phase, t.body].join(" "),
              ),
            )
            .map((t) => (
              <form
                key={t.id + t.phase + t.reply}
                className="zg-card zg-pad zg-stack"
                onSubmit={formFor("ticket")}
              >
                <input type="hidden" name="id" value={t.id} />
                <h2>
                  {t.topic} · {t.company}
                </h2>
                <p>
                  {t.customer} · {t.email} · {dateInIndia(t.created)}
                </p>
                <small>{t.id}</small>
                <p>{t.body}</p>
                <label className="zg-label">
                  Status
                  <select name="phase" defaultValue={t.phase}>
                    {["open", "in progress", "won", "closed"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {t.actor ? (
                  <label className="zg-label">
                    In-app reply
                    <textarea
                      maxLength={1800}
                      name="reply"
                      defaultValue={t.reply || ""}
                    />
                  </label>
                ) : (
                  <a
                    className="zg-link"
                    href={
                      "mailto:" +
                      encodeURIComponent(t.email) +
                      "?subject=" +
                      encodeURIComponent("ZeroGraph · " + t.topic)
                    }
                  >
                    Prepare reply
                  </a>
                )}
                <button className="zg-btn primary" disabled={busy}>
                  Save request
                </button>
              </form>
            ))}
        </>
      )}
      {tab === "Verification" && (
        <>
          <section className="zg-card zg-pad zg-stack">
            <h2>Authorized signatories</h2>
            {data.partners.length === 0 ? (
              <p>No verification bodies appointed.</p>
            ) : (
              data.partners.map((x) => (
                <div className="zg-between" key={String(x.email)}>
                  <span>
                    {x.body} · {x.email} · {x.accreditation} · {x.scope} ·{" "}
                    {x.valid_until}
                  </span>
                  {x.enabled ? (
                    <button
                      className="zg-btn"
                      disabled={busy}
                      onClick={() => act("suspend", { email: x.email })}
                    >
                      Suspend signatory
                    </button>
                  ) : (
                    <span>Suspended</span>
                  )}
                </div>
              ))
            )}
          </section>
          <form
            className="zg-card zg-pad zg-stack"
            onSubmit={formFor("partner")}
          >
            <h2>Register a signatory</h2>
            <Field name="body" title="Legal entity" />
            <Field name="email" title="Signatory email" type="email" />
            <Field name="accreditation" title="Accreditation reference" />
            <Field name="scope" title="Approved scope" max={400} />
            <Field name="valid_until" type="date" title="Valid until" />
            <label>
              <input type="checkbox" required name="confirmed" value="true" /> I
              checked the appointment, independence, current accreditation scope
              and signatory authorization.
            </label>
            <button className="zg-btn primary" disabled={busy}>
              Enable signatory
            </button>
          </form>
        </>
      )}
      {tab === "Reviews" && (
        <>
          <form
            className="zg-card zg-pad zg-stack"
            onSubmit={formFor("review")}
          >
            <h2>Review register</h2>
            <p>
              Log source checks, independent opinions, pilot interviews and
              written permissions. Entries stay private. Publish claims only
              after checking the evidence.
            </p>
            <label className="zg-label">
              Review type
              <select name="kind">
                <option value="factor">Emission factor update</option>
                <option value="methodology">
                  Independent methodology review
                </option>
                <option value="consent">Case study consent</option>
                <option value="partner">Verification agreement</option>
                <option value="interview">Customer interview</option>
              </select>
            </label>
            <Field name="subject" title="Subject" />
            <Field
              name="source"
              title="Source or document reference"
              max={400}
            />
            <Field name="notes" title="Findings and actions" max={1500} />
            <Field name="review_on" title="Next review" type="date" />
            <button className="zg-btn primary" disabled={busy}>
              Record review
            </button>
          </form>
          <Table
            title="Review history"
            cols={["kind", "subject", "source", "notes", "review_on"]}
            rows={data.reviews}
          />
        </>
      )}
      {tab === "Activity" && (
        <>
          <Table
            title="Security events"
            rows={data.alerts}
            cols={["event_type", "severity", "created_at"]}
          />
          <Table
            title="Operator activity"
            rows={data.actions}
            cols={["action", "subject", "happened"]}
          />
          <Table
            title="Organization audit trail"
            rows={data.audit}
            cols={["entity_type", "action", "created_at"]}
          />
        </>
      )}
      <small>
        Lists show up to 200 recent records, or 100 for activity. Totals include
        older records.
      </small>
    </>
  );
}
export default function Owner() {
  const { user, loading } = useAuth();
  return (
    <div className="zg">
      <Helmet>
        <title>Business operations | ZeroGraph</title>
        <meta name="robots" content="noindex,nofollow" />
      </Helmet>
      <main className="launch-office zg-stack">
        <Link to="/dashboard" className="zg-link">
          ← ZeroGraph workspace
        </Link>
        <h1>Business operations</h1>
        {loading ? (
          <p>Checking sign-in…</p>
        ) : !user ? (
          <section className="zg-card zg-pad zg-stack">
            <h2>Private dashboard</h2>
            <p>
              Sign in with the Google account for {ownerName}, the owner of
              ZeroGraph.
            </p>
            <Link to="/login" className="zg-btn primary">
              Sign in
            </Link>
          </section>
        ) : (
          <OfficeView key={user.id} id={user.id} />
        )}
      </main>
    </div>
  );
}
