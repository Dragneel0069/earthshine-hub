import { useCheckoutAvailability } from "./useCheckoutAvailability";
import { call, countView } from "./operations";
import { contactEmail, contactHref, ownerName } from "@/lib/contact";
import { lazy, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Fingerprint,
  Zap,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  LockKeyhole,
  Mail,
  Menu,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { SEO } from "@/components/shared/SEO";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import {
  calculate,
  precise,
  currentYear,
  ceaUrl,
  desnzUrl,
  factors,
  fy,
  tonnes,
  years,
} from "./model";
import "./landing.css";

const Billing = lazy(() => import("./Billing"));

const pages = {
  "/billing": "Business subscription",
  "/pricing": "Pricing and plans",
  "/security": "Account and workspace security",
  "/pilots": "Carbon reporting pilot for Indian businesses",
  "/methodology": "Emissions calculation methodology",
  "/contact": "Request a demo or pilot",
};
const menu = [
  {
    label: "Product",
    links: [
      ["How it works", "/#platform"],
      ["Open dashboard", "/dashboard"],
      ["Interactive demo", "/demo"],
      ["Electricity calculator", "/#estimate"],
      ["Industrial activities", "/tools/industry"],
      ["Report preview", "/demo/reports"],
    ],
  },
  {
    label: "Resources",
    links: [
      ["Methodology", "/methodology"],
      ["Check a report", "/verify"],
      ["Verification guide", "/certifications"],
      ["Reporting guides", "/blog"],
      ["Inventory checklist", "/quiz"],
      ["Security", "/security"],
      ["Sample report", "/demo/reports"],
      ["Frequently asked questions", "/pricing#faq"],
      ["Contact us", "/contact"],
    ],
  },
];
function Brand() {
  return (
    <Link to="/" className="lp-logo">
      <img src="/mark.svg" width="35" height="35" alt="" />
      ZeroGraph
    </Link>
  );
}
function Header() {
  const { user } = useAuth();
  const pageVisit = useLocation().pathname;
  useEffect(() => {
    const section = pageVisit.slice(1) || "home";
    if (["home", "contact", "pricing", "billing"].includes(section))
      countView(section);
  }, [pageVisit]);
  const [mobile, setMobile] = useState(false);
  const [open, setOpen] = useState("");
  const node = useRef<HTMLElement>(null);
  const location = useLocation();
  function close() {
    setOpen("");
    setMobile(false);
  }
  useEffect(() => close(), [location]);
  useEffect(() => {
    function outside(e: Event) {
      if (!node.current?.contains(e.target as Node)) close();
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  return (
    <header className="lp-head" ref={node}>
      <div className="lp-wrap lp-row">
        <Brand />
        <nav id="lp-nav" aria-label="Main" className={mobile ? "is-open" : ""}>
          {menu.map((m) => (
            <div key={m.label} className="lp-drop">
              <button
                aria-expanded={open === m.label}
                onClick={() => setOpen(open === m.label ? "" : m.label)}
              >
                {m.label}
                <ChevronDown size={14} />
              </button>
              {open === m.label && (
                <div>
                  {m.links.map(([label, to]) => (
                    <Link key={to} to={to}>
                      {label}
                      <ArrowUpRight size={14} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          <Link to="/pricing">Pricing</Link>
          <Link className="lp-mobile-only" to="/contact">
            Request a demo
          </Link>
          {!user && (
            <Link className="lp-mobile-only" to="/login">
              Sign in
            </Link>
          )}
        </nav>
        <div className="lp-flex">
          {!user && (
            <Link className="lp-sign" to="/login">
              Sign in
            </Link>
          )}
          <Link
            className="lp-button lp-small"
            to={user ? "/dashboard" : "/signup"}
          >
            {user ? "Dashboard" : "Get started"}
            <ArrowRight size={16} />
          </Link>
          <button
            aria-label={mobile ? "Close menu" : "Open menu"}
            className="lp-menu"
            aria-expanded={mobile}
            aria-controls="lp-nav"
            onClick={() => setMobile(!mobile)}
          >
            {mobile ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Estimate({
  year,
  setYear,
}: {
  year: number;
  setYear: (y: number) => void;
}) {
  const [quantity, setQuantity] = useState("");
  const navigate = useNavigate();
  const f = factors(year).find((f) => f.key === "grid")!;
  const n = Number(quantity);
  let kg: number | undefined;
  try {
    if (quantity) kg = calculate(n, f.rate);
  } catch {
    kg = undefined;
  }
  return (
    <section id="estimate" className="lp-tint">
      <div className="lp-wrap lp-section lp-duo">
        <div>
          <div className="lp-kicker">Built for India</div>
          <h2>What’s the footprint of your electricity bill?</h2>
          <p>
            Enter one month’s grid consumption to estimate Scope 2 emissions.
            Change the financial year to see how India’s grid factor affects
            your result. The estimate covers CO₂ only.
          </p>
          <ul className="lp-list">
            <li>
              <CalendarDays />
              April to March financial years
            </li>
            <li>
              <Zap />
              Central Electricity Authority grid factors
            </li>
            <li>
              <Fingerprint />A source and year for every estimate
            </li>
          </ul>
          <Link className="lp-link" to="/methodology">
            Explore the methodology <ArrowRight />
          </Link>
        </div>
        <form
          className="lp-estimate lp-box"
          onSubmit={(e) => {
            e.preventDefault();
            if (kg != null)
              navigate("/calculator", {
                state: { electricity: { year, quantity: n } },
              });
          }}
        >
          <h3>
            <Zap /> Electricity calculator
          </h3>
          <div className="lp-form-pair">
            <label>
              Monthly consumption
              <span>
                <input
                  aria-label="Monthly electricity consumption"
                  placeholder="Enter kWh"
                  type="number"
                  min="0"
                  max="1000000000000"
                  step="any"
                  required
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
                <b>kWh</b>
              </span>
            </label>
            <label>
              Financial year
              <select
                aria-label="Electricity financial year"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {years().map((y) => (
                  <option key={y} value={y}>
                    {fy(y)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="lp-output" aria-live="polite">
            <span>Estimated grid emissions</span>
            {kg != null ? (
              <>
                <output>
                  {precise(kg)} <small>kg CO₂</small>
                </output>
                <p>
                  {precise(n)} kWh × {f.rate} kg CO₂/kWh
                </p>
              </>
            ) : !quantity ? (
              <p>
                Enter kWh from your bill to see the estimate. The rate for this
                calculation is {f.rate} kg CO₂/kWh.
              </p>
            ) : (
              <p role="alert">
                Enter a positive consumption of up to 1 trillion kWh.
              </p>
            )}
          </div>
          <p className="lp-smallprint">
            <a
              className="lp-link"
              href={ceaUrl}
              target="_blank"
              rel="noreferrer"
            >
              {f.source} <ArrowUpRight size={14} />
            </a>
          </p>
          <button className="lp-button" disabled={kg == null}>
            Continue in calculator <ArrowRight size={17} />
          </button>
        </form>
      </div>
    </section>
  );
}

const securityItems = [
  [
    LockKeyhole,
    "Verified sign-in",
    "Sign in with Google or use a password and a link sent to your email. Open the link in the same browser on the same device.",
  ],
  [
    Users,
    "Access by organization",
    "Administrators invite teammates as viewers or editors. Membership and permissions are checked in the database for each organization.",
  ],
  [
    ClipboardCheck,
    "Activity history",
    "The organization ledger records changes to activities and team access. Each activity retains its factor, unit and source.",
  ],
] as const;
function Security({ full = false }: { full?: boolean }) {
  const Heading = full ? "h1" : "h2";
  return (
    <section id="security" className="lp-dark">
      <div className="lp-wrap lp-section">
        <div className="lp-kicker">
          <ShieldCheck size={17} /> Workspace security
        </div>
        <Heading>Control who can see and change your data.</Heading>
        <div className="lp-trio">
          {securityItems.map(([Icon, title, copy]) => (
            <article key={title}>
              <Icon />
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
        {!full && (
          <Link className="lp-link" to="/security">
            How workspace access works <ArrowRight />
          </Link>
        )}
      </div>
    </section>
  );
}
function Access() {
  return (
    <section className="lp-section lp-wrap lp-duo">
      <div>
        <h2>Give each teammate the access they need.</h2>
        <p>
          In Settings, create an invitation for a specific email address and
          share the code privately. Each code works once and expires after 48
          hours. You can cancel it or remove an active member.
        </p>
        <Link className="lp-link" to="/privacy">
          Privacy policy <ArrowRight />
        </Link>
      </div>
      <div className="lp-stack">
        {[
          [
            "Viewers",
            "Read the organization’s inventory and report summaries.",
          ],
          [
            "Editors",
            "Manage activities, attach evidence and submit a frozen inventory for review.",
          ],
          [
            "Administrators",
            "Manage team and partner access, review submissions by other users and issue or revoke reports.",
          ],
          [
            "External reviewers",
            "Open one issued version and its linked documents through a time-limited invitation.",
          ],
          [
            "On shared devices",
            "Sign out and remove local browser data and exported files. Revoking access cannot recall downloads or copies.",
          ],
        ].map(([title, copy]) => (
          <article key={title}>
            <h3>{title}</h3>
            <p>{copy}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

const plans = [
  {
    name: "Starter",
    price: "Free",
    copy: "Explore the tools on your own.",
    items: [
      "Carbon calculator",
      "Interactive dashboard",
      "Browser workspaces",
      "Draft PDF and CSV exports",
    ],
    action: "Start calculating free",
    to: "/calculator",
  },
  {
    name: "Business",
    price: "₹2,999",
    copy: "30 days free for your first organization. Then ₹2,999 monthly or ₹29,990 annually. No automatic charge for the trial.",
    items: [
      "Everything in Starter",
      "Shared organization workspace",
      "Team roles and invitations",
      "Facility and evidence checks",
      "Two-person review and signed PDFs",
      "Supplier requests and audit exports",
    ],
    action: "View Business plan",
    to: "/billing",
  },
  {
    name: "Enterprise",
    price: "Custom",
    copy: "Discuss your rollout requirements.",
    items: [
      "Sites and team access",
      "Reporting and data sources",
      "Onboarding and support needs",
      "Scope and fees by agreement",
    ],
    action: "Talk to us",
    to: "/contact?plan=Enterprise",
  },
];
function Pricing({ full = false }: { full?: boolean }) {
  const availability = useCheckoutAvailability();
  const enquire = !availability.data;
  const Heading = full ? "h1" : "h2";
  return (
    <section id="pricing" className="lp-wrap lp-section">
      <div className="lp-center">
        <div className="lp-kicker">Pricing</div>
        <Heading>Start free. Bring your team when you’re ready.</Heading>
        <p>
          {enquire && !availability.isPending
            ? "Online checkout is currently unavailable. Request Business access or ask for a custom Enterprise proposal."
            : "Choose monthly or annual billing for each organization, or request a custom Enterprise proposal."}
        </p>
      </div>
      <div className="lp-trio lp-plans">
        {plans.map((plan, i) => (
          <article key={plan.name} className="lp-box">
            <div className="lp-row">
              <h3>{plan.name}</h3>
              {i === 1 && <span>For teams</span>}
            </div>
            <p>{plan.copy}</p>
            <strong>
              {plan.price}
              {i === 1 && <small> / month</small>}
            </strong>
            <ul className="lp-list">
              {plan.items.map((item) => (
                <li key={item}>
                  <Check />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              className={i === 1 ? "lp-button" : "lp-button lp-light"}
              to={plan.name === "Business" && enquire ? "/contact?plan=Business" : plan.to}
            >
              {plan.name === "Business" && enquire ? "Request Business access" : plan.action}
              <ArrowRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
const questions = [
  [
    "Do I need an account to try ZeroGraph?",
    "No. You can explore the fictional demo, calculate emissions and create a workspace in your browser without a credit card. Sign in to work with teammates.",
  ],
  [
    "Can I import my existing spreadsheet?",
    "Yes. Upload a CSV or Excel (.xlsx) file with the six template headers and matching units. For Excel, use the first worksheet and paste formulas as values. Each file can contain up to 500 activity rows and be up to 1 MB.",
  ],
  [
    "Which emission factors are used?",
    "Grid electricity and power generation use India’s Central Electricity Authority data. Other defaults use UK DESNZ conversion factors, labelled as proxies. You can enter a documented custom factor.",
  ],
  [
    "Will this generate a certified compliance filing?",
    "No. Teams can attach evidence, document estimates and issue a version after a separate administrator approves it. The QR code opens the status page. Selecting the PDF also checks file integrity. Independent assurance requires a separate engagement. BRSR and GRI exports cover selected emissions indicators.",
  ],
  [
    "Where is my data stored?",
    "Browser workspaces stay on this device. Shared inventories are stored in Supabase with organization access checks. Exported files and browser data remain on your device after sign-out.",
  ],
  [
    "How does Business billing work?",
    "An organization administrator can review the Business plan and see checkout availability. Each Razorpay authorization covers up to 12 monthly payments of ₹2,999 or two annual payments of ₹29,990. Cancel renewal in your organization’s billing settings before the next payment. Contact us for Enterprise pricing.",
  ],
];
function FAQ() {
  return (
    <section id="faq" className="lp-tint">
      <div className="lp-wrap lp-section lp-faq">
        <div>
          <div className="lp-kicker">FAQ</div>
          <h2>Common questions</h2>
          <Link className="lp-link" to="/contact">
            Ask us a question <ArrowRight />
          </Link>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={19} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
function Methodology() {
  const [year, setYear] = useState(currentYear());
  return (
    <>
      <section className="lp-wrap lp-section">
        <div className="lp-center">
          <div className="lp-kicker">Methodology</div>
          <h1>Follow the calculation.</h1>
          <p>
            Multiply the activity quantity by its emission factor to get
            kilograms of emissions. Divide by 1,000 for tonnes. Each record
            preserves the source and rate used.
          </p>
        </div>
        <div className="lp-duo lp-method">
          <article>
            <h3>Grid electricity in India</h3>
            <p>
              The location-based grid estimate uses the CEA weighted average
              including renewables. See Annexure I, page 22, column 6. One tonne
              of CO₂ per MWh equals one kg of CO₂ per kWh. For years after FY
              2025–26, the calculator labels the reused rate as a proxy.
            </p>
            <a
              className="lp-link"
              target="_blank"
              rel="noreferrer"
              href={ceaUrl}
            >
              CEA database v22 <ArrowUpRight />
            </a>
          </article>
          <article>
            <h3>Generating your own power</h3>
            <p>
              For power generation, CEA v22 Appendix B gives CO₂ factors
              including oxidation. Enter the fuel’s gross energy input in GJ on
              a gross calorific value (GCV) basis. Do not enter electrical
              output or count the same fuel in litres as well.
            </p>
            <h3>Other activities</h3>
            <p>
              For each UK DESNZ factor, look up the row ID in the 2025 flat
              file. We divide rates per tonne by 1,000 for inputs in kg. Treat
              these as proxies outside the UK and check for local or supplier
              data.
            </p>
            <a
              className="lp-link"
              target="_blank"
              rel="noreferrer"
              href={desnzUrl}
            >
              DESNZ 2025 factors <ArrowUpRight />
            </a>
          </article>
        </div>
        <div className="lp-box">
          <div className="lp-row">
            <h3>Factor library</h3>
            <label className="lp-period">
              {fy(year)} <ChevronDown size={15} />
              <select
                aria-label="Factor financial year"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
              >
                {years().map((y) => (
                  <option key={y} value={y}>
                    {fy(y)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="lp-table">
            <table>
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Scope</th>
                  <th>Emissions per unit</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {factors(year).map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td>{row.scope}</td>
                    <td>
                      {row.rate} kg{" "}
                      {row.source.startsWith("CEA India v22") ? "CO₂" : "CO₂e"}/
                      {row.unit}
                    </td>
                    <td>
                      <a
                        className="lp-link"
                        target="_blank"
                        rel="noreferrer"
                        href={
                          row.source.startsWith("CEA India v22")
                            ? ceaUrl
                            : desnzUrl
                        }
                      >
                        {row.source}
                        {row.source.startsWith("UK DESNZ") ? " · UK proxy" : ""}
                        <ArrowUpRight size={14} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="lp-smallprint">
            The reporting year runs from April through March. An activity is
            counted in the month of its start date. Totals include drafts and
            exclude rejected records.
          </p>
        </div>
      </section>
      <Estimate year={year} setYear={setYear} />
    </>
  );
}
function Pilots() {
  return (
    <section className="lp-wrap lp-section">
      <div className="lp-center">
        <div className="lp-kicker">Reporting pilot</div>
        <h1>Start with one month of bills.</h1>
        <p>
          Choose a reporting boundary and a person to review the figures. We’ll
          agree on scope and fees before you share records.
        </p>
      </div>
      <div className="lp-duo lp-method">
        <article>
          <h3>One office</h3>
          <p>
            Compare purchased electricity with the bill, confirm the financial
            year and trace each Scope 2 figure to the grid factor.
          </p>
          <h3>One factory</h3>
          <p>
            Separate purchased electricity from on-site fuel use. Record the
            units and look for missing invoices or duplicate entries.
          </p>
          <h3>Multiple sites</h3>
          <p>
            Assign each entry to a facility. Compare monthly coverage, reconcile
            the consolidated total and flag gaps before review.
          </p>
        </article>
        <article>
          <h3>What you’ll receive</h3>
          <p>
            A draft inventory, an activity file and a list of open questions.
            Independent verification requires a separate engagement with a
            qualified provider.
          </p>
          <h3>How to assess the pilot</h3>
          <p>
            Record preparation time, missing documents and corrections. Compare
            the totals with your source records and decide whether to expand
            coverage.
          </p>
          <p>
            Tell us your site count, reporting period and deadline. Keep bills
            and personal records out of the enquiry. Publishing any results
            requires separate written permission.
          </p>
          <Link className="lp-button" to="/contact?plan=Pilot">
            Request a pilot <ArrowRight />
          </Link>
          <Link className="lp-link" to="/demo/reports">
            Explore a sample report <ArrowRight />
          </Link>
        </article>
      </div>
    </section>
  );
}
function Contact() {
  const location = useLocation();
  const plan = new URLSearchParams(location.search).get("plan");
  const [topic, setTopic] = useState(
    plan === "Pilot"
      ? "Reporting pilot"
      : plan === "Business"
        ? "Business subscription"
        : plan === "Enterprise"
          ? "Enterprise rollout"
          : plan === "Verification"
            ? "Verification partnership"
            : "Product demo",
  );
  const [draft, setDraft] = useState("");
  const [receipt, showReceipt] = useState("");
  const [busy, lock] = useState(false);
  const [failure, setFailure] = useState("");
  return (
    <section className="lp-wrap lp-section lp-duo lp-contact">
      <div>
        <div className="lp-kicker">Contact ZeroGraph</div>
        <h1>Tell us about your reporting needs.</h1>
        <p>
          Request a demo or scope a pilot. Include the number of sites,
          activities you track and your reporting deadline. Please leave
          sensitive records out of your enquiry.
        </p>
        {topic === "Verification partnership" && (
          <p>
            Include your verification body, accreditation directory link, sector
            coverage and engagement regions. Describe how you assess
            independence for each engagement.
          </p>
        )}
        <p>
          <strong>{ownerName}</strong> · Owner, ZeroGraph
        </p>
        <a className="lp-link" href={contactHref}>
          <Mail />
          {contactEmail}
        </a>
      </div>
      <form
        className="lp-box lp-stack"
        onChange={() => {
          setDraft("");
          showReceipt("");
          setFailure("");
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const message = String(form.get("message")).trim();
          if (message.length < 5) {
            setFailure("Enter at least five characters after trimming spaces.");
            return;
          }
          if (
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
            "submit"
          ) {
            if (busy || receipt) return;
            lock(true);
            setFailure("");
            setDraft("");
            void call<string>("zg_contact", {
              customer: form.get("name"),
              company: form.get("company"),
              reply_to: form.get("email"),
              topic,
              message,
            })
              .then((id) => showReceipt(id))
              .catch((e) =>
                setFailure(e.message + " You can still prepare an email below."),
              )
              .finally(() => lock(false));
            return;
          }
          const body = [
            "Hello ZeroGraph,",
            "",
            topic,
            "",
            message,
            "",
            String(form.get("name")).trim(),
            String(form.get("company")).trim(),
            String(form.get("email")).trim(),
          ].join("\n");
          setDraft(body);
          window.location.href =
            contactHref +
            "?subject=" +
            encodeURIComponent("ZeroGraph · " + topic) +
            "&body=" +
            encodeURIComponent(body);
        }}
      >
        <label>
          I'm interested in
          <select
            disabled={busy}
            name="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          >
            {[
              "Product demo",
              "Reporting pilot",
              "Business subscription",
              "Enterprise rollout",
              "Verification partnership",
              "General enquiry",
            ].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Your name
          <input
            disabled={busy}
            name="name"
            required
            maxLength={80}
            pattern=".*\S.*"
            autoComplete="name"
          />
        </label>
        <label>
          Work email
          <input
            type="email"
            disabled={busy}
            name="email"
            pattern=".+@.+[.].+"
            title="Enter a complete email address, such as name@example.com"
            required
            maxLength={254}
            autoComplete="email"
          />
        </label>
        <label>
          Organization
          <input
            disabled={busy}
            name="company"
            required
            maxLength={120}
            pattern=".*\S.*"
            autoComplete="organization"
          />
        </label>
        <label>
          Message
          <textarea
            rows={4}
            disabled={busy}
            name="message"
            required
            minLength={5}
            maxLength={650}
            placeholder="We’re preparing our first report for two facilities…"
          />
        </label>
        <button
          className="lp-button"
          type="submit"
          value="submit"
          disabled={busy || !!receipt}
        >
          {busy
            ? "Submitting…"
            : receipt
              ? "Enquiry received"
              : "Submit enquiry"}{" "}
          <ArrowRight size={16} />
        </button>
        {receipt && (
          <div role="status">
            Request received · Reference {receipt}. Keep this reference for
            follow-up.
          </div>
        )}
        {failure && (
          <p role="alert">{failure}</p>
        )}
        <p className="lp-smallprint">
          Submit directly to ZeroGraph or use your email app. We store direct
          enquiries to respond to your request. Signed-in requests use your
          account email.
        </p>
        <button disabled={busy} className="lp-link" value="email">
          Prepare email <ArrowUpRight size={16} />
        </button>
        <p className="lp-smallprint" role="status">
          {draft
            ? `Send the draft in your email app. If it didn’t open, copy your enquiry and email ${contactEmail}.`
            : "Opens your email app. Review the draft and send it to complete your request."}
        </p>
        {draft && (
          <button
            type="button"
            className="lp-link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(draft);
                toast.success("Enquiry copied");
              } catch {
                toast.error("Copy your message from the form.");
              }
            }}
          >
            <Copy /> Copy enquiry
          </button>
        )}
      </form>
    </section>
  );
}
function Closing() {
  return (
    <section className="lp-wrap lp-end" id="pilot">
      <div>
        <h2>Ready to measure your footprint?</h2>
        <p>Start with one bill or plan a pilot with your team.</p>
        <div className="lp-buttons">
          <Link className="lp-button" to="/calculator">
            Start calculating free <ArrowRight size={17} />
          </Link>
          <Link className="lp-button lp-light" to="/contact">
            Request a demo
          </Link>
        </div>
      </div>
    </section>
  );
}
function Footer() {
  return (
    <footer className="lp-wrap lp-footer">
      <div className="lp-row">
        <Brand />
        <div className="lp-flex">
          <Link to="/methodology">Methodology</Link>
          <Link to="/blog">Guides</Link>
          <Link to="/pilots">Reporting pilots</Link>
          <Link to="/security">Security</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/contact">Contact</Link>
          <Link to="/login">Sign in</Link>
        </div>
      </div>
      <div className="lp-row">
        <span>
          © {new Date().getFullYear()} ZeroGraph · Owned by {ownerName}
        </span>
        <div className="lp-flex">
          <Link to="/verify">Check a report</Link>
          <Link to="/exchange">Partner inbox</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
        </div>
      </div>
    </footer>
  );
}

export default function Platform() {
  const { pathname: rawPathname, search, hash, key } = useLocation();
  const pathname = rawPathname.toLowerCase().replace(/\/+$/, "") || "/";
  const title = pages[pathname as keyof typeof pages];

  useEffect(() => {
    const anchor = hash.slice(1);
    if (anchor)
      document.getElementById(anchor)?.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [pathname, hash, key]);
  return (
    <div className="lp">
      <SEO
        title={title || "Carbon accounting for Indian businesses"}
        url={title ? pathname : "/"}
        noIndex={pathname === "/billing"}
      />
      <a href="#main" className="skip-to-content">
        Skip to content
      </a>
      <Header />
      <main id="main">
        {pathname === "/billing" ? (
          <Billing />
        ) : pathname === "/pricing" ? (
          <>
            <Pricing full />
            <FAQ />
          </>
        ) : pathname === "/security" ? (
          <>
            <Security full />
            <Access />
          </>
        ) : pathname === "/methodology" ? (
          <Methodology />
        ) : pathname === "/pilots" ? (
          <Pilots />
        ) : pathname === "/contact" ? (
          <Contact key={new URLSearchParams(search).get("plan")} />
        ) : (
          null
        )}
        {pathname !== "/contact" && pathname !== "/billing" && <Closing />}
      </main>
      <Footer />
    </div>
  );
}

// Keep public learning and assurance pages on the same navigation and metadata.
export function ResourcePage({
  title,
  description,
  children,
  noIndex = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  noIndex?: boolean;
}) {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="lp">
      <SEO
        title={title}
        description={description}
        url={pathname}
        noIndex={noIndex}
      />
      <a href="#main" className="skip-to-content">
        Skip to content
      </a>
      <Header />
      <main className="lp-wrap lp-section lp-resource" id="main">
        {children}
      </main>
      <Footer />
    </div>
  );
}
