import {
  Access,
  Start,
  Sites,
  Calendar,
  CloudSettings,
  Help,
} from "./Customer";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { contactEmail, contactHref } from "@/lib/contact";
import { workspaceRoute } from "./routes";
import { WorkspaceLink } from "./WorkspaceLink";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Calculator as Calc,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CircleHelp,
  Cloud,
  Database,
  Download,
  FileBarChart2,
  FileUp,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Plus,
  Settings2,
  Target,
  UserRound,
  Leaf,
  ListChecks,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { SEO } from "@/components/shared/SEO";
import { Overview } from "./Charts";
import { ActivityList, Calculator, ActivityForm } from "./Activity";
import { Factors, ImportData, Export, Reports } from "./Reporting";
import {
  format,
  fy,
  precise,
  summarize,
  tonnes,
  type Item,
  type Summary,
} from "./model";
import { useWorkspace, type Workspace } from "./useWorkspace";
import { VerifyAccount } from "./VerifyAccount";
import { Team, JoinTeam } from "./Team";

const navigation = [
  {
    path: "/dashboard",
    label: "Overview",
    title: "Emissions overview",
    icon: LayoutDashboard,
  },
  { path: "/activity", label: "Activity log", icon: ListChecks },
  {
    path: "/calculator",
    label: "Calculator",
    title: "Carbon calculator",
    icon: Calc,
  },
  {
    path: "/reports",
    label: "Reports",
    title: "Emissions reports",
    icon: FileBarChart2,
  },
  { path: "/plan", label: "Reduction plan", icon: Target },
  { path: "/data-import", label: "Import data", icon: FileUp },
  { path: "/factors", label: "Emission factors", icon: Database },
  {
    path: "/settings",
    label: "Settings",
    title: "Workspace settings",
    icon: Settings2,
  },
  { path: "/help", label: "Help & support", icon: CircleHelp },
];
type Modal = "switch" | "create" | "export" | "activity" | "delete" | "account";
function NewWorkspace({
  w,
  online = false,
  done,
}: {
  w: Workspace;
  online?: boolean;
  done: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="zg-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await w.create(name, online);
          done();
          toast.success("Workspace created");
        } catch (err) {
          setError(err.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="zg-label">
        Organization name
        <input
          autoFocus
          required
          maxLength={80}
          placeholder="Your organization"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <p>
        {online
          ? "Your new organization will be linked to your account."
          : "Your new inventory starts empty. It stays in this browser and is visible to anyone using this browser profile. Clearing site data removes it."}
      </p>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="zg-btn primary">
        Create workspace <ArrowRight size={16} />
      </button>
      {!online && !w.user && (
        <p>
          For an account workspace, <Link to="/signup">sign up</Link> or{" "}
          <Link to="/login">sign in</Link>.
        </p>
      )}
    </form>
  );
}
function Plan({ s }: { s: Summary }) {
  const [rates, setRates] = useState<Record<string, number>>({});
  const saving = s.categories.reduce(
    (n, c) => n + ((rates[c.label] || 0) * c.kg) / 100,
    0,
  );
  if (!s.total)
    return (
      <div className="zg-card zg-pad">
        Record emissions to model potential reductions.
      </div>
    );
  return (
    <div className="zg-columns">
      <section className="zg-card zg-pad zg-stack">
        <h2>Model a reduction</h2>
        <p>
          Adjust activity volumes to compare potential savings against{" "}
          {fy(s.year)}. This scenario uses the recorded factor mix and leaves
          the inventory unchanged.
        </p>
        {s.categories.map((c) => (
          <label key={c.label} className="zg-label">
            <span className="zg-between">
              {c.label} · {tonnes(c.kg)} tCO₂e <b>{rates[c.label] || 0}%</b>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={rates[c.label] || 0}
              onChange={(e) =>
                setRates({ ...rates, [c.label]: Number(e.target.value) })
              }
            />
          </label>
        ))}
        <button className="zg-btn" onClick={() => setRates({})}>
          Reset scenario
        </button>
      </section>
      <aside className="zg-card zg-pad zg-stack">
        <h2>Projected emissions</h2>
        <div className="zg-result">
          <h2>{tonnes(Math.max(0, s.total - saving))} tCO₂e</h2>
          <p>
            Down {format((100 * saving) / s.total)}% from {tonnes(s.total)}{" "}
            tCO₂e
          </p>
        </div>
        <p>
          Modelled saving of {precise(saving / 1000)} tCO₂e for the recorded
          activities. Actual reductions depend on future activity and emission
          factors.
        </p>
        <p>
          Your largest recorded source is {s.categories[0].label.toLowerCase()}.
          Adjust its slider to see how a change affects the total.
        </p>
      </aside>
    </div>
  );
}

export default function Inventory() {
  const w = useWorkspace();
  const owner = useQuery({
    queryKey: ["owner-profile", w.user?.id],
    enabled: w.cloud && !!w.user && !w.verificationRequired,
    retry: 1,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("zg_owner_profile");
      if (error) throw error;
      return data;
    },
  });
  const ownerLink =
    w.cloud && owner.isSuccess && owner.data ? (
      <Link className="zg-link" to="/owner">
        Business operations
      </Link>
    ) : null;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const route = workspaceRoute(pathname);
  const page = navigation.find((p) => p.path === route.page) ?? navigation[0];
  const title = page.title || page.label;
  const [modal, setModal] = useState<Modal>();
  const [item, setItem] = useState<Item>();
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    setModal(undefined);
    setMobile(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    setModal(undefined);
  }, [w.id]);
  useEffect(() => {
    if (
      pathname !== "/dashboard" ||
      !w.cloud ||
      !w.role ||
      w.loading ||
      w.problem
    )
      return;
    try {
      const key = "zg.billingReturn";
      const age = Date.now() - Number(sessionStorage.getItem(key));
      sessionStorage.removeItem(key);
      if (age >= 0 && age < 30 * 60 * 1000)
        navigate("/billing", { replace: true });
    } catch {
      // The administrator can also open billing directly in Settings.
    }
  }, [pathname, w.cloud, w.role, w.loading, w.problem, navigate]);
  const close = () => setModal(undefined);
  const openActivity = (row?: Item) => {
    setItem(row);
    setModal("activity");
  };
  const home = () => {
    close();
    navigate("/dashboard");
  };
  function choose(id: string) {
    if (id === "demo") {
      close();
      navigate("/demo");
      return;
    }
    try {
      w.select(id);
      home();
    } catch (err) {
      toast.error(err.message);
    }
  }
  if (w.loading || w.problem || w.needsOrg)
    return (
      <main className="zg zg-center">
        <section className="zg-card zg-pad zg-stack">
          <Brand />
          {w.loading ? (
            "Loading workspace…"
          ) : w.verificationRequired && !w.problem ? (
            <VerifyAccount email={w.user.email} />
          ) : w.problem ? (
            <>
              <p role="alert">{w.problem}</p>
              <button
                className="zg-btn"
                onClick={() => window.location.reload()}
              >
                Reload
              </button>
            </>
          ) : (
            <>
              <Link className="zg-link" to="/exchange">
                Open supplier or auditor inbox
              </Link>
              {ownerLink}
              <h2>Create your organization</h2>
              <NewWorkspace w={w} online done={home} />
              <JoinTeam w={w} done={home} />
            </>
          )}
          {w.organizations.length > 0 &&
            w.organizations.map((o) => (
              <button
                key={o.id}
                className="zg-btn"
                onClick={() => w.select(o.id)}
              >
                {o.name}
              </button>
            ))}
          {w.user && !w.loading && (
            <button className="zg-link" onClick={() => w.signOut()}>
              Sign out
            </button>
          )}
        </section>
      </main>
    );
  const s = summarize(w.rows, w.year);
  const prev = summarize(w.rows, w.year - 1);
  const activeYear = !["/settings", "/help"].includes(page.path);
  const nav = (from: number, to: number) =>
    navigation.slice(from, to).map(({ path, label, icon: Icon }) => (
      <WorkspaceLink
        to={path}
        onClick={() => setMobile(false)}
        aria-current={page.path === path ? "page" : undefined}
        key={path}
      >
        <Icon size={19} />
        {label}
      </WorkspaceLink>
    ));
  const type = w.demo
    ? "Demo workspace"
    : w.cloud
      ? "Cloud workspace"
      : "This browser";
  const account = (
    <>
      {ownerLink}
      {w.user ? (
        <button
          className="zg-btn"
          onClick={async () => {
            await w.signOut();
            close();
          }}
        >
          <LogOut size={16} />
          Sign out
        </button>
      ) : (
        <div className="zg-actions">
          <Link className="zg-btn" to="/login">
            Sign in
          </Link>
          <Link className="zg-btn primary" to="/signup">
            Create account
          </Link>
        </div>
      )}
    </>
  );
  const sidebar = (
    <>
      <Brand />
      <button
        className="zg-switch"
        onClick={() => {
          setMobile(false);
          setModal("switch");
        }}
      >
        <span className="zg-building">
          <Building2 size={20} />
        </span>
        <span>
          <b>{w.name}</b>
          <small>{type}</small>
        </span>
        <ChevronsUpDown size={16} />
      </button>
      <nav aria-label="Workspace">
        <h3>Workspace</h3>
        {nav(0, 5)}
        <h3>Data</h3>
        {nav(5, 7)}
      </nav>
      <div className="zg-bottom">
        {w.demo && (
          <div className="zg-promo">
            <Leaf size={20} />
            <b>Try your own data</b>
            <p>Start with a blank workspace for your business.</p>
            <button
              onClick={() => {
                setMobile(false);
                setModal("create");
              }}
            >
              Create workspace <ArrowRight size={15} />
            </button>
          </div>
        )}
        <nav aria-label="More">{nav(7, 9)}</nav>
        <button
          className="zg-person"
          onClick={() => {
            setMobile(false);
            setModal("account");
          }}
        >
          <span>
            <UserRound size={19} />
          </span>
          <span>
            <b>{w.user?.email || "Guest user"}</b>
            <small>{w.user ? "Manage account" : "Sign in to ZeroGraph"}</small>
          </span>
          {w.user ? <ChevronsUpDown size={16} /> : <LogIn size={17} />}
        </button>
      </div>
    </>
  );
  const titles: Record<Modal, string> = {
    activity: item
      ? w.canEdit &&
        item.status === "draft" &&
        (!item.end || item.end === item.date)
        ? "Edit activity"
        : "Activity details"
      : "Add activity",
    export: "Export report",
    switch: "Switch workspace",
    create: "Create workspace",
    delete: w.demo ? "Reset demo data?" : "Delete workspace?",
    account: "Your account",
  };
  return (
    <div className="zg zg-shell">
      <SEO
        title={
          page.path === "/dashboard"
            ? "Carbon Footprint Calculator & Reporting"
            : title
        }
        url={pathname}
        noIndex={
          pathname !== "/demo" &&
          page.path !== "/calculator" &&
          page.path !== "/factors"
        }
      />
      <a className="skip-to-content" href="#content">
        Skip to content
      </a>
      <aside className="zg-side">{sidebar}</aside>
      <div className="zg-mobile">
        <Brand />
        <span className="zg-inline">
          <button className="zg-context" onClick={() => setModal("switch")}>
            {w.demo ? "Demo data" : w.name}
            <ChevronDown size={12} />
          </button>
          <button aria-label="Open navigation" onClick={() => setMobile(true)}>
            <Menu />
          </button>
        </span>
      </div>
      <Dialog open={mobile} onOpenChange={setMobile}>
        <DialogContent className="zg zg-drawer">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <DialogDescription className="sr-only">
            Workspace menu
          </DialogDescription>
          {sidebar}
        </DialogContent>
      </Dialog>
      <main id="content" className="zg-main">
        <header className="zg-head">
          <h1>{title}</h1>
          <div className="zg-actions">
            {activeYear && (
              <label className="zg-pick">
                <CalendarDays size={16} />
                <select
                  aria-label="Financial year"
                  value={w.year}
                  onChange={(e) => w.setYear(Number(e.target.value))}
                >
                  {w.years.map((y) => (
                    <option key={y} value={y}>
                      {fy(y)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </label>
            )}
            {page.path === "/dashboard" && w.canExport && (
              <button
                className="zg-btn zg-export"
                onClick={() => setModal("export")}
              >
                <Download size={16} />
                Export report
              </button>
            )}
            {["/dashboard", "/activity"].includes(page.path) && w.canEdit && (
              <button className="zg-btn primary" onClick={() => openActivity()}>
                <Plus size={18} />
                Add activity
              </button>
            )}
            {page.path === "/activity" && w.canEdit && (
              <WorkspaceLink to="/data-import" className="zg-btn zg-export">
                <FileUp size={16} />
                Import CSV
              </WorkspaceLink>
            )}
          </div>
        </header>
        <Access w={w} />
        {w.demo && (
          <div className="zg-demo-note">
            Fictional sample data · Changes stay in this browser.{" "}
            <Link to="/dashboard">Return to my inventory</Link>
          </div>
        )}
        {!w.demo && !s.rows.length && page.path === "/dashboard" && (
          <div className="zg-callout">
            <strong>Your inventory is empty for {fy(w.year)}.</strong>{" "}
            <WorkspaceLink to="/data-import">Import a CSV</WorkspaceLink> or add
            one activity at a time.
          </div>
        )}
        <div
          className="zg-stack zg-content"
          key={page.path === "/calculator" ? w.id : w.id + "-" + w.year}
        >
          {page.path === "/dashboard" && (
            <>
              <Start w={w} s={s} />
              <Overview summary={s} previous={prev} />
              <Sites s={s} prev={prev} />
              <ActivityList recent rows={s.rows} edit={openActivity} />
            </>
          )}
          {page.path === "/activity" && (
            <ActivityList rows={s.rows} edit={openActivity} />
          )}
          {page.path === "/calculator" && <Calculator w={w} />}
          {page.path === "/reports" && <Reports w={w} summary={s} />}
          {page.path === "/plan" && <Plan s={s} />}
          {page.path === "/data-import" && <ImportData w={w} />}
          {page.path === "/factors" && <Factors w={w} />}
          {page.path === "/settings" && (
            <div className="zg-columns">
              <section className="zg-card zg-pad zg-stack">
                <h2>{w.name}</h2>
                <p>{type} · Financial years run from April to March.</p>
                <p>
                  {w.cloud
                    ? "Records sync with your organization's Supabase account."
                    : "This workspace is stored on this device. Anyone who uses this browser profile can access it. Download your records before clearing site data."}
                </p>
                <button onClick={() => setModal("switch")} className="zg-btn">
                  Switch workspace
                </button>
                <button
                  onClick={() => setModal("create")}
                  className="zg-btn primary"
                >
                  Create browser workspace
                </button>
                {!w.cloud && <Calendar />}
                {!w.cloud && <LocalBackup w={w} done={home} />}
                {!w.cloud && (
                  <button
                    className="zg-btn danger-light"
                    onClick={() => setModal("delete")}
                  >
                    {w.demo ? "Reset demo data" : "Delete workspace"}
                  </button>
                )}
              </section>
              <section className="zg-card zg-pad zg-stack">
                <h2>Account</h2>
                <p>
                  {w.user?.email ||
                    "Sign in to work with your organization's shared inventory. Browser data stays separate."}
                </p>
                {w.role && <p>Organization role · {w.role}</p>}
                {w.cloud && w.role === "admin" && (
                  <Link to="/billing" className="zg-btn">
                    Manage Business billing <ArrowRight size={16} />
                  </Link>
                )}
                {account}
                {w.user && <JoinTeam w={w} done={home} />}
              </section>
              {w.role === "admin" && <CloudSettings w={w} />}
              {w.role === "admin" && <Team w={w} />}
            </div>
          )}
          {page.path === "/help" && (
            <div className="zg-columns">
              <section className="zg-card zg-pad zg-stack">
                <Help w={w} />
                <h2>From your first bill to a report</h2>
                <p>
                  1.{" "}
                  <button
                    className="zg-link"
                    onClick={() => setModal("create")}
                  >
                    Create a workspace
                  </button>{" "}
                  to keep your figures separate from the demo. Browser
                  workspaces stay on this device.
                </p>
                <p>
                  2. Gather your utility bills, fuel receipts and travel logs.
                  Use the{" "}
                  <WorkspaceLink to="/calculator">calculator</WorkspaceLink> or{" "}
                  <WorkspaceLink to="/data-import">import a CSV</WorkspaceLink>{" "}
                  for each April–March financial year.
                </p>
                <p>
                  3. Review quantities and units in the{" "}
                  <WorkspaceLink to="/activity">activity log</WorkspaceLink>.
                  Select a row to see the exact calculation or edit a draft.
                  Charts use the start month of each activity.
                </p>
                <p>
                  4. Check the{" "}
                  <WorkspaceLink to="/factors">factor library</WorkspaceLink>{" "}
                  and{" "}
                  <WorkspaceLink to="/reports">
                    download your inventory
                  </WorkspaceLink>
                  . A comparison appears once both years have records in every
                  month.
                </p>
              </section>
              <section className="zg-card zg-pad zg-stack">
                <h2>Work with ZeroGraph</h2>
                <p>
                  Need help with facility data, local factors or a reporting
                  pilot for your team?
                </p>
                <a
                  className="zg-btn primary"
                  href={`${contactHref}?subject=ZeroGraph%20pilot`}
                >
                  Contact the team <ArrowRight size={16} />
                </a>
                <p>{contactEmail}</p>
                <Link className="zg-link" to="/">
                  About the platform <ArrowRight size={16} />
                </Link>
              </section>
            </div>
          )}
        </div>
        <footer className="zg-between">
          <span>
            {type} ·{" "}
            {w.demo
              ? "Illustrative data"
              : w.cloud
                ? "Organization inventory"
                : "Stored locally"}
          </span>
          <Link to="/">About ZeroGraph</Link>
        </footer>
      </main>
      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogContent className="zg zg-modal">
          <DialogTitle>{titles[modal]}</DialogTitle>
          <DialogDescription
            className={modal === "activity" ? "zg-sub" : "sr-only"}
          >
            {w.name} · {type}
          </DialogDescription>
          {modal === "activity" && (
            <ActivityForm w={w} item={item} onDone={close} />
          )}
          {modal === "export" && <Export w={w} summary={s} />}
          {modal === "create" && <NewWorkspace w={w} done={home} />}
          {modal === "switch" && (
            <div className="zg-stack">
              {w.organizations.map((o) => (
                <button
                  key={o.id}
                  className="zg-option"
                  onClick={() => choose(o.id)}
                >
                  <Cloud size={18} />
                  <span>
                    {o.name}
                    <small>Cloud workspace</small>
                  </span>
                  {w.id === o.id && <Check size={16} />}
                </button>
              ))}
              {w.spaces.map((space) => (
                <button
                  key={space.id}
                  className="zg-option"
                  onClick={() => choose(space.id)}
                >
                  <Building2 size={18} />
                  <span>
                    {space.name}
                    <small>
                      {space.id === "demo" ? "Demo workspace" : "This browser"}
                    </small>
                  </span>
                  {w.id === space.id && <Check size={16} />}
                </button>
              ))}
              <button
                className="zg-btn primary"
                onClick={() => setModal("create")}
              >
                <Plus size={17} />
                Create workspace
              </button>
            </div>
          )}
          {modal === "account" && (
            <div className="zg-stack">
              <p>
                {w.user?.email ||
                  "Sign in to work with your organization. Local activities and demo data stay in this browser."}
              </p>
              {account}
            </div>
          )}
          {modal === "delete" && (
            <div className="zg-stack">
              <p>
                This will{" "}
                {w.demo
                  ? "replace changes to the demo with the original sample records."
                  : "permanently remove all local records for " +
                    w.name +
                    "."}{" "}
                Other workspaces will be unchanged.
              </p>
              <button
                className="zg-btn danger"
                onClick={() => {
                  try {
                    w.removeLocal();
                    if (w.demo) {
                      close();
                      navigate("/demo");
                    } else home();
                  } catch (err) {
                    toast.error(err.message);
                  }
                }}
              >
                {w.demo ? "Reset demo data" : "Confirm deletion"}
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
function LocalBackup({ w, done }: { w: Workspace; done: () => void }) {
  const [error, setError] = useState("");
  return (
    <>
      <h2>Backup and recovery</h2>
      <p>
        Keep a copy of all years and original factors. Restore a backup as a
        separate browser workspace. Store your backup securely.
      </p>
      {!w.demo && (
        <button className="zg-btn" onClick={w.backup}>
          <Download size={16} />
          Download backup
        </button>
      )}
      <label className="zg-label">
        Restore a ZeroGraph backup
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError("");
            try {
              if (file.size > 5_000_000)
                throw Error("This backup is over 5 MB.");
              w.restore(await file.text());
              done();
              toast.success("Backup restored to a new workspace");
            } catch (err) {
              setError(err.message);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function Brand() {
  return (
    <Link className="zg-brand" to="/">
      <img src="/mark.svg" alt="" width="36" height="36" />
      ZeroGraph
    </Link>
  );
}
