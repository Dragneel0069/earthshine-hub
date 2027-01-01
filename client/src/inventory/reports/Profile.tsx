import type { Workspace } from "../useWorkspace";
import { ElectricityRegister } from "../workpapers/ElectricityRegister";
import { useState } from "react";
import { toast } from "sonner";
import {
  assess,
  categories,
  months,
  requirements,
  key,
  type Pack,
  type Profile,
  type Requirement,
} from "./api";
import { resourceErrors, resourceGroups } from "../../../supabase/functions/issue-inventory/resources.ts";
import { Action } from "./Shared";
import { ScopeTwo } from "./ScopeTwo";
const fields = [
  ["legal", "Legal entity"],
  ["sector", "Industry"],
  ["method", "Consolidation method"],
  ["boundary", "Operations, facilities and boundary"],
  ["exclusions", "Exclusions and rationale"],
  ["uncertainty", "Uncertainty and data controls"],
  ["gwp", "Gases, GWP basis and source year"],
  ["marketNote", "Scope 2 instruments and market method"],
  ["baseNote", "Comparison basis and recalculation policy"],
  ["reduction", "Actions, owners and timelines"],
] as const;
const isoFields = [
  ["isoPurpose", "Inventory purpose"],
  ["isoUsers", "Intended report users"],
  ["isoSignificance", "Criteria for significant indirect emissions"],
] as const;
const numeric = [
  ["revenue", "Turnover in INR"],
  ["ppp", "PPP-adjusted turnover in international dollars"],
  ["staff", "Headcount"],
  ["production", "Physical output"],
  ["unit", "Output unit"],
  ["market", "Market-based Scope 2 in tCO₂e"],
  ["target", "Reduction goal (%)"],
] as const;
export function Setup({
  pack,
  w,
  save,
  local,
  canEdit,
}: {
  pack: Pack;
  w: Workspace;
  save: (profile: Profile) => Promise<void>;
  local: boolean;
  canEdit: boolean;
}) {
  const { rows, year } = pack;
  const [p, set] = useState<Profile>(() => ({
    ...pack.profile,
    requirements: requirements(rows, pack.profile.requirements),
  }));
  const [extra, add] = useState({ site: "", label: "", scope: 1 });
  const changes = (patch: Partial<Profile>) => set({ ...p, ...patch });
  const resourceChecks = resourceErrors(p.resources);
  const stats = assess({ ...pack, profile: p });
  function revise(i: number, due: number[]) {
    changes({
      requirements: p.requirements.map((r, j) =>
        i === j ? { ...r, due: due.slice().sort((a, b) => a - b) } : r,
      ),
    });
  }
  function include() {
    const r: Requirement = {
      ...extra,
      site: extra.site.trim(),
      label: extra.label.trim(),
      due: months.map((_, i) => i),
    };
    if (!r.site || !r.label || p.requirements.some((a) => key(r) === key(a)))
      return toast.error("Choose a distinct facility, scope and source.");
    changes({ requirements: [...p.requirements, r] });
    add({ site: "", label: "", scope: 1 });
  }
  return (
    <div className="zg-stack">
      <section className="zg-card zg-pad zg-stack">
        <h2>Reporting boundary</h2>
        <p>
          Describe the financial year, including omissions and assumptions. All
          required fields below appear in the detailed report. Save partial work
          at any time.
        </p>
        <div className="rp-grid">
          {fields.map(([k, title]) => (
            <label className="zg-label" key={k}>
              {title}
              {k === "legal" || k === "sector" || k === "method" ? (
                <input
                  value={p[k]}
                  maxLength={130}
                  onChange={(e) => changes({ [k]: e.target.value })}
                />
              ) : (
                <textarea
                  maxLength={1500}
                  rows={3}
                  value={p[k]}
                  onChange={(e) => changes({ [k]: e.target.value })}
                />
              )}
            </label>
          ))}
          <label className="zg-label">
            Comparison year
            <select
              value={p.base}
              onChange={(e) => changes({ base: e.target.value })}
            >
              <option value="">No comparison</option>
              {Array.from({ length: year - 2019 }, (_, i) => year - 1 - i).map(
                (n) => (
                  <option value={n} key={n}>
                    April {n} – March {n + 1}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
        <h2>ISO 14064-1:2018 reporting controls</h2>
        <p>Record how the inventory will be used and how sources of indirect emissions are assessed for inclusion.</p>
        <div className="rp-grid">
          {isoFields.map(([field, label]) => (
            <label key={field} className="zg-label">
              {label}
              <textarea maxLength={500} rows={3} value={p[field] ?? ""}
                onChange={(event) => changes({ [field]: event.target.value })} />
            </label>
          ))}
        </div>
        <h2>Optional performance data</h2>
        <p>
          Leave unavailable figures blank. The market-based figure is shown
          separately from the location-based total.
        </p>
        <div className="rp-grid">
          {numeric.map(([k, title]) => (
            <label key={k} className="zg-label">
              {title}
              <input
                type={k === "unit" ? "text" : "number"}
                step="any"
                min={0}
                value={p[k]}
                onChange={(e) => changes({ [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <ScopeTwo
          rows={rows}
          disabled={!canEdit}
          apply={(market, marketNote) => changes({ market, marketNote })}
        />
        <ElectricityRegister w={w} rows={rows} apply={(market, marketNote) => changes({ market, marketNote })} />

      </section>
      <section className="zg-card zg-pad zg-stack">
        <h2>Energy, water and waste</h2>
        <p>
          Enter annual totals and their sources for selected BRSR Principle 6
          and BRSR Core metrics. Leave unknown amounts blank and use zero only
          when the records confirm it. Figures and source notes appear in
          disclosure exports and the detailed inventory. Avoid confidential
          information in source notes.
        </p>
        {resourceGroups.map(({ key, label, ref, unit, fields, help }) => (
          <fieldset className="rp-item zg-stack" key={key} disabled={!canEdit}>
            <legend>{label} · {ref}</legend>
            <p>{help}</p>
            <div className="rp-grid">
              {fields.map((f) => (
                <label className="zg-label" key={f.key}>
                  {f.label} ({unit})
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={p.resources?.[f.key] ?? ""}
                    onChange={(event) =>
                      changes({ resources: { ...p.resources, [f.key]: event.target.value } })
                    }
                  />
                </label>
              ))}
            </div>
            <label className="zg-label">
              {label} source and calculation basis
              <textarea
                maxLength={500}
                rows={2}
                value={p.resources?.[key] ?? ""}
                onChange={(event) =>
                  changes({ resources: { ...p.resources, [key]: event.target.value } })
                }
              />
            </label>
          </fieldset>
        ))}
        {!!resourceChecks.length && (
          <ul className="rp-list">
            {resourceChecks.map((message) => <li key={message}>{message}</li>)}
          </ul>
        )}
      </section>
      <section className="zg-card zg-pad zg-stack">
        <h2>
          Expected sources · {stats.covered} of {stats.expected} months covered
        </h2>
        <p>
          Confirm the months you expect a record for at each site. Add omitted
          sources using the exact activity label. For annual invoices select the
          period start month. Explain irregular schedules in the boundary.
        </p>
        {stats.checks.map((r, i) => (
          <div className="rp-item zg-stack" key={i}>
            <div className="rp-row">
              <b>
                {r.site || "No facility"} · S{r.scope} · {r.label}
              </b>
              <button
                className="zg-link"
                onClick={() =>
                  revise(
                    i,
                    months.map((_, n) => n),
                  )
                }
              >
                Monthly
              </button>
              <button className="zg-link" onClick={() => revise(i, r.found)}>
                Use recorded months
              </button>
              {!r.found.length && (
                <button
                  className="zg-link"
                  onClick={() =>
                    changes({
                      requirements: p.requirements.filter((_, j) => i !== j),
                    })
                  }
                >
                  Remove
                </button>
              )}
            </div>
            <div className="rp-months">
              {months.map((m, n) => (
                <button
                  key={m}
                  aria-pressed={r.due.includes(n)}
                  className={r.missing.includes(n) ? "gap" : ""}
                  onClick={() =>
                    revise(
                      i,
                      r.due.includes(n)
                        ? r.due.filter((j) => j !== n)
                        : [...r.due, n],
                    )
                  }
                >
                  {m}
                </button>
              ))}
            </div>
            {!!r.missing.length && (
              <p>Missing {r.missing.map((n) => months[n]).join(", ")}</p>
            )}
            {!!r.extra.length && (
              <p>
                Include months with records ·{" "}
                {r.extra.map((n) => months[n]).join(", ")}
              </p>
            )}
          </div>
        ))}
        <div className="rp-grid">
          <label className="zg-label">
            Facility
            <input
              maxLength={100}
              value={extra.site}
              onChange={(e) => add({ ...extra, site: e.target.value })}
            />
          </label>
          <label className="zg-label">
            Expected activity label
            <input
              maxLength={120}
              value={extra.label}
              onChange={(e) => add({ ...extra, label: e.target.value })}
            />
          </label>
          <label className="zg-label">
            Scope
            <select
              value={extra.scope}
              onChange={(e) => add({ ...extra, scope: +e.target.value })}
            >
              {[1, 2, 3].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <div>
          <button className="zg-btn" onClick={include}>
            Add expected source
          </button>
        </div>
      </section>
      <section className="zg-card zg-pad zg-stack">
        <h2>Scope 3 screening</h2>
        <p>
          For each category without records, explain why it is excluded or what
          information is missing. For included sources, add any assumptions.
        </p>
        <div className="rp-grid">
          {categories.map((name, i) => (
            <label key={name} className="zg-label">
              {i + 1}. {name} · {stats.scope3[i].count} rows
              <textarea
                maxLength={1500}
                rows={2}
                value={p.screening[i]}
                onChange={(e) =>
                  changes({
                    screening: p.screening.map((s, n) =>
                      n === i ? e.target.value : s,
                    ),
                  })
                }
              />
            </label>
          ))}
        </div>
      </section>
      <div className="rp-save rp-row">
        <Action primary disabled={!canEdit || !!resourceChecks.length} run={() => save(p)}>
          {local ? "Apply to this draft" : "Save reporting setup"}
        </Action>
        <span>
          {local
            ? "Temporary until you leave reports"
            : "Changes appear in the next version"}
        </span>
      </div>
    </div>
  );
}
