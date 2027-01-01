import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import Papa from "papaparse";
import { type Workspace } from "../useWorkspace";
import { activityCount, precise, summarize, type Summary } from "../model";
import { download } from "../csv";
import {
  assess,
  blank,
  disclosures,
  jsonFile,
  months,
  pct,
  report,
  type Inventory,
  type Pack,
  type Profile,
} from "./api";
import { example, entries } from "./draft";
import { Setup } from "./Profile";
import { Action } from "./Shared";
import { quantityAnomalies } from "../workpapers/dataQuality";
import { GroupInventory } from "../workpapers/GroupInventory";
import { SupplierScorecards } from "../workpapers/SupplierScorecards";
import { BrsrCore } from "../workpapers/BrsrCore";
import { Assessments } from "../workpapers/Assessments";
import { ProductReports } from "../workpapers/ProductReports";
import { ClimateDisclosure } from "./ClimateDisclosure";
import { EvidenceRegisters } from "../workpapers/EvidenceRegisters";
import { disclosureRegisters, specialistRegisters } from "../workpapers/registerDefinitions";
import { SatelliteScenes } from "../workpapers/SatelliteScenes";
import { SpecialistCalculators } from "../workpapers/SpecialistCalculators";
import { FilingCheck } from "./FilingCheck";
import { Evidence } from "./Evidence";
import { Partners, Review } from "./Review";
import { SupplierFollowUps } from "./SupplierFollowUps";
import { needsFollowUp, pendingSuppliers } from "./supplierFollowUps";
import "./reports.css";
const tabs = [
  "Overview",
  "Setup",
  "Evidence",
  "Approval",
  "Partners",
  "Disclosures",
  "Products",
  "Assessments",
  "Group inventory",
  "Specialist tools",
];
type Props = { w: Workspace; s: Summary; children: ReactNode };
export default function Center({ w, s, children }: Props) {
  const queryClient = useQueryClient();
  const refData = { org: w.id, year: w.year };
  const key = ["reporting", w.user?.id, w.id, w.year];
  const cloud = useQuery({
    queryKey: key,
    queryFn: () => report<Inventory>("load", refData),
    enabled: w.canExport && w.cloud,
    retry: 1,
    gcTime: 0,
  });
  const [draft, setDraft] = useState<Profile>();
  const [tab, show] = useState(0);
  const [now, setNow] = useState(Date.now);
  const checkFollowUps = w.cloud && w.canExport && w.role === "admin";
  useEffect(() => {
    if (!checkFollowUps) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [checkFollowUps]);
  if (!w.canExport) return children;
  if (w.cloud && (cloud.isError || !cloud.data))
    return (
      <div className="zg-stack">
        {cloud.isError ? (
          <div role="alert">
            Reporting controls unavailable.{" "}
            <button className="zg-link" onClick={() => cloud.refetch()}>
              Retry
            </button>
          </div>
        ) : (
          <p>Checking report permissions…</p>
        )}
        {children}
      </div>
    );
  const sample = w.demo ? example(s) : null;
  const initial = sample ? sample.profile : { ...blank(w.year), legal: w.name };
  const profile = w.cloud
    ? cloud.data.pack.profile || initial
    : draft || initial;
  const prev = summarize(w.rows, +profile.base);
  const pack: Pack = w.cloud
    ? { ...cloud.data.pack, profile }
    : {
        profile,
        org: w.name,
        year: w.year,
        rows: sample?.rows || entries(s),
        baseline: prev.rows.length ? prev.byScope.map((n) => n / 1000) : null,
      };
  const a = assess(pack);
  const { requests = [], versions = [] } = w.cloud
    ? cloud.data
    : { requests: [], versions: [] };
  const admin = w.role === "admin";
  const due = checkFollowUps && tab === 0
    ? pendingSuppliers(requests, now).filter((request) => needsFollowUp(request, now)).length
    : 0;
  const base = "FY" + w.year + "-draft";
  async function mutate(task: string, args: Record<string, unknown> = {}) {
    if (task !== "refresh") await report(task, { ...refData, ...args });
    await Promise.all([
      cloud.refetch({ throwOnError: true }),
      queryClient.invalidateQueries({
        queryKey: ["inventory", w.user?.id, w.id],
      }),
    ]);
    toast.success(
      task === "refresh"
        ? "Version issued"
        : task === "invite"
          ? "Request created. Share the partner inbox link."
          : "Changes saved",
    );
  }
  const preview = async () => {
    const { documentPdf } = await import("./document");
    await w.verifyExport();
    documentPdf(pack, w.demo).save("ZeroGraph-" + base + ".pdf");
  };
  const anomalies = tab === 0 ? quantityAnomalies(pack.rows) : [];
  const disclosureRows = tab === 5 ? disclosures(pack, a) : [];
  const stats = [
    ["Source-months", a.covered + " / " + a.expected],
    ["Primary documents", pct(a.primary, pack.rows.length)],
    ["Estimated rows", String(a.estimated)],
    ["Proxy emissions", pct(a.proxy, a.total)],
  ];
  return (
    <div className="zg-stack rp">
      <nav className="rp-tabs" aria-label="Report tools">
        {tabs.map((t, i) => (i === 8 && !w.cloud ? null :
          <button
            key={t}
            aria-current={tab === i ? "page" : undefined}
            onClick={() => show(i)}
          >
            {t}
          </button>
        ))}
      </nav>
      {tab === 0 && (
        <>
          {due > 0 && (
            <section className="zg-card zg-pad zg-stack">
              <h2>Supplier follow-ups</h2>
              <p>{due} supplier {due === 1 ? "request needs" : "requests need"} follow-up.</p>
              <div><button className="zg-btn" onClick={() => show(4)}>Review supplier follow-ups</button></div>
            </section>
          )}
          <section className="zg-card zg-pad zg-stack">
            <div className="rp-row">
              <h2>Inventory readiness</h2>
              <span className="rp-tag">
                {w.demo
                  ? "Illustrative sample"
                  : w.cloud
                    ? a.errors.length
                      ? a.errors.length + " open checks"
                      : "Ready to submit"
                    : "Browser draft"}
              </span>
            </div>
            {pack.rows.length ? (
              <>
                <div className="rp-stats">
                  {stats.map(([label, v]) => (
                    <div key={label}>
                      <strong>{v}</strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
                <p>
                  Coverage follows each facility and source schedule, initially
                  monthly. Supporting files cover {a.documents} of{" "}
                  {activityCount(pack.rows.length)}. Proxy share is weighted by
                  emissions.
                </p>
              </>
            ) : (
              <p>
                There are no activity records for this year. Add records to
                assess coverage and evidence.
              </p>
            )}
            {anomalies.length > 0 && (
              <details>
                <summary>Review unusual activity quantities ({anomalies.length})</summary>
                <p>Compare each flagged month with the other recorded months for the same facility and activity. Check seasonality, billing changes and source records.</p>
                <ul className="rp-list">
                  {anomalies.slice(0, 20).map((row, index) => (
                    <li key={index}>{row.site} · {row.label} · {row.month} · {precise(row.quantity)} {row.unit} (typical {precise(row.baseline)})</li>
                  ))}
                </ul>
              </details>
            )}
            {a.errors.length > 0 && (
              <details>
                <summary>Review open checks</summary>
                <ul className="rp-list">
                  {a.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
                {a.checks
                  .filter((c) => c.missing.length)
                  .map((c, i) => (
                    <p key={i}>
                      {c.site} · {c.label} · Missing{" "}
                      {c.missing.map((n) => months[n]).join(", ")}
                    </p>
                  ))}
                {[...a.invalid, ...a.duplicates].slice(0, 20).map((r, i) => (
                  <p key={"row" + i}>
                    Check {r.date} · {r.site} · {r.factor.label} · {r.quantity}{" "}
                    {r.factor.unit}
                  </p>
                ))}
              </details>
            )}
            <div className="rp-row">
              <Action primary disabled={!pack.rows.length} run={preview}>
                Download detailed draft
              </Action>
              <button className="zg-btn" onClick={() => show(1)}>
                Set reporting boundary
              </button>
              {!!versions.length && (
                <button className="zg-link" onClick={() => show(3)}>
                  View {versions.length} versions
                </button>
              )}
            </div>
          </section>
          {children}
        </>
      )}
      {tab === 1 && (
        <Setup
          key={w.id + ":" + w.year}
          pack={pack}
          w={w}
          local={!w.cloud}
          canEdit={!w.cloud || w.canEdit}
          save={async (p) => {
            if (w.cloud) await mutate("profile", { profile: p });
            else {
              setDraft(p);
              toast.success("Applied to this draft");
            }
            show(0);
          }}
        />
      )}
      {tab === 2 && (
        <Evidence
          pack={pack}
          refData={refData}
          save={
            w.cloud && w.canEdit ? (args) => mutate("proof", args) : undefined
          }
        />
      )}
      {tab === 3 && w.cloud && (
        <Review {...{ admin, mutate, versions, refData }} errors={a.errors} />
      )}
      {tab === 4 && w.cloud && (
        <>
          {admin && (
            <SupplierFollowUps key={w.id + ":" + w.year} requests={requests}
              year={w.year} now={now} verifyExport={w.verifyExport} />
          )}
          <Partners key={w.id + ":" + w.year} {...{ admin, mutate, versions, refData, requests }} />
          {admin && <SupplierScorecards key={w.id + ":" + w.year} w={w} requests={requests} />}

        </>
      )}
      {(tab === 3 || tab === 4) && !w.cloud && (
        <section className="zg-card zg-pad zg-stack">
          <h2>{tab === 3 ? "Approve an inventory" : "Work with partners"}</h2>
          <p>
            Approval, signing and restricted partner access require a verified
            organization workspace. Browser drafts and fictional samples cannot
            be issued.
          </p>
          <div className="rp-row">
            <Link className="zg-btn primary" to="/login">
              Sign in
            </Link>
            <Link to="/verify" className="zg-link">
              Check an issued report
            </Link>
          </div>
        </section>
      )}
      {tab === 9 && (
        <>
          <SatelliteScenes key={w.id + ":" + w.year} w={w} />
          <SpecialistCalculators key={w.id + ":" + w.year} w={w} />
          <EvidenceRegisters key={w.id + ":" + w.year} w={w} title="Specialist evidence and action registers" definitions={specialistRegisters} />
        </>
      )}
      {tab === 8 && w.cloud && <GroupInventory key={w.id + ":" + w.year} w={w} />}
      {tab === 7 && <Assessments key={w.id + ":" + w.year} w={w} />}
      {tab === 6 && <ProductReports key={w.id + ":" + w.year} w={w} />}
      {tab === 5 && (
        <>
          <section className="zg-card zg-pad zg-stack">
            <h2>BRSR and GRI preparation</h2>
            <p>
              Selected Principle 6 emissions, energy, water and waste indicators
              and GRI 305 emissions metrics. E refers to essential indicators and
              L to leadership indicators. Confirm your reporting boundary, units
              and denominators before filing.
            </p>
            <div className="rp-row">
              <button className="zg-btn" onClick={() => show(1)}>
                Open reporting setup
              </button>
              <Action
                primary
                run={async () => {
                  await w.verifyExport();
                  download(
                    "ZeroGraph-" + base + "-disclosures.csv",
                    Papa.unparse(
                      [
                        [
                          "Entity",
                          "FY start",
                          "Status",
                          "Reference",
                          "Indicator",
                          "Value",
                          "Unit",
                          "Notes",
                        ],
                        ...disclosureRows.map((row) => [
                          profile.legal,
                          pack.year,
                          w.demo ? "Illustrative" : "Draft",
                          ...row,
                        ]),
                      ],
                      { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ },
                    ),
                  );
                }}
              >
                Download disclosure CSV
              </Action>
              <Action
                run={async () => {
                  await w.verifyExport();
                  jsonFile(base, {
                    schema: "zerograph.inventory.v1",
                    status: w.demo ? "sample" : "draft",
                    pack,
                    disclosures: disclosureRows,
                  });
                }}
              >
                Export inventory JSON
              </Action>
            </div>
            <div className="zg-scroll">
              <table>
                <thead>
                  <tr>
                    {["Reference", "Indicator", "Value", "Unit", "Basis"].map(
                      (t) => (
                        <th key={t}>{t}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {disclosureRows.map((row, i) => (
                    <tr key={i}>
                      {row.map((v, j) => (
                        <td key={j}>{v || "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Use the versioned JSON export for internal integrations. It includes
              private information. For an approved snapshot open Approval, review
              the version and export its frozen JSON.
            </p>
          </section>
          <ClimateDisclosure key={w.id + ":" + w.year} w={w} pack={pack} inventory={a} />
          <EvidenceRegisters key={w.id + ":" + w.year} w={w} title="International and filing preparation registers" definitions={disclosureRegisters} />
          <BrsrCore key={w.id + ":" + w.year} w={w} />
          <FilingCheck
            key={JSON.stringify([w.id, w.year, disclosureRows])}
            year={w.year}
            rows={disclosureRows}
            verifyExport={w.verifyExport}
          />
        </>
      )}
    </div>
  );
}
