import { suggestFactors } from "./workpapers/dataQuality";
import { WorkspaceLink } from "./WorkspaceLink";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  ChevronRight,
  Search,
  Trash2,
  Upload,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import {
  calculate,
  ceaUrl,
  desnzUrl,
  dateLabel,
  defaultDate,
  factors,
  fy,
  makeItem,
  activityCount,
  precise,
  scopes,
  sum,
  today,
  yearOf,
  type Factor,
  type Item,
  type Scope,
} from "./model";
import type { Workspace } from "./useWorkspace";

export function ActivityForm({
  w,
  item,
  initial,
  onDone,
  inline = false,
  estimate,
}: {
  w: Workspace;
  item?: Item;
  initial?: string;
  onDone: () => void;
  inline?: boolean;
  estimate?: { year: number; quantity: number };
}) {
  const [date, setDate] = useState(
    item?.date ?? defaultDate(estimate?.year ?? w.year),
  );
  // A year change updates the rate without discarding an unfinished entry.
  const [formYear, setFormYear] = useState(w.year);
  if (inline && formYear !== w.year) {
    setFormYear(w.year);
    setDate(defaultDate(w.year));
  }
  const [quantity, setQuantity] = useState(
    item ? String(item.quantity) : estimate ? String(estimate.quantity) : "",
  );
  const [site, setSite] = useState(item?.site ?? "");
  const [note, setNote] = useState(item?.note ?? "");
  const recorded = item?.factor.key === "custom" ? item.factor : undefined;
  const [source, setSource] = useState(
    item
      ? "saved"
      : initial === "custom" || factors(w.year).some((f) => f.key === initial)
        ? initial
        : "grid",
  );
  const [rate, setRate] = useState(String(recorded?.rate ?? ""));
  const [reference, setReference] = useState(recorded?.source ?? "");
  const [label, setLabel] = useState(recorded?.label ?? "");
  const [unit, setUnit] = useState(recorded?.unit ?? "");
  const [scope, setScope] = useState<Scope>(recorded?.scope ?? 1);
  const [factorSearch, searchFactors] = useState("");
  const [factorUnit, filterFactorUnit] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const year = date ? yearOf(date) : w.year;
  const library = factors(year);
  const suggested = suggestFactors(library, factorSearch, factorUnit);
  const custom = source === "custom";
  const f: Factor = custom
    ? {
        key: "custom",
        label: label.trim(),
        scope,
        unit: unit.trim(),
        rate: rate ? Number(rate) : null,
        category: "Custom activities",
        source: reference.trim(),
      }
    : source === "saved"
      ? item.factor
      : (library.find((f) => f.key === source) ?? library[0]);
  const readonly =
    item &&
    (!w.canEdit ||
      item.status !== "draft" ||
      (item.end && item.end !== item.date));
  let result: number;
  try {
    result = calculate(Number(quantity), f.rate);
  } catch {
    result = null;
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !w.canEdit || readonly) return;
    setBusy(true);
    setError("");
    try {
      if (removing) await w.save([], item, true);
      else {
        const record = makeItem(f, Number(quantity), date, site, note);
        if (item) record.id = item.id;
        await w.save([record], item);
      }
      toast.success(
        removing
          ? "Activity removed"
          : (item ? "Activity updated" : "Activity saved") + " · " + fy(year),
      );
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save activity.");
    } finally {
      setBusy(false);
    }
  }
  if (removing)
    return (
      <form className="zg-stack" onSubmit={submit}>
        <h2>Delete this activity?</h2>
        <p>
          {item.factor.label} · {dateLabel(item.date)} · {precise(item.kg)} kg
          CO₂e. This will change the inventory and future reports.
        </p>
        {f.key.startsWith("cea-") && (
          <p>
            Use the gross energy content of fuel consumed to generate power, in
            GJ. Do not count that fuel twice.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="zg-actions">
          <button
            type="button"
            className="zg-btn"
            onClick={() => setRemoving(false)}
          >
            Cancel
          </button>
          <button disabled={busy} className="zg-btn danger">
            Confirm deletion
          </button>
        </div>
      </form>
    );
  return (
    <form onSubmit={submit}>
      <fieldset className="zg-stack" disabled={busy || !!readonly}>
        <label className="zg-label">
          Activity type
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            {item && (
              <option value="saved">
                {item.factor.label} · recorded factor
              </option>
            )}
            {scopes.map((s) => (
              <optgroup label={"Scope " + s} key={s}>
                {library
                  .filter((f) => f.scope === s)
                  .map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
              </optgroup>
            ))}
            <option value="custom">Custom emission factor</option>
          </select>
        </label>
        {!item && (
          <details className="launch-info">
            <summary>Find a suggested factor</summary>
            <div className="zg-pair">
              <label className="zg-label">Activity description
                <input value={factorSearch} maxLength={120} onChange={(event) => searchFactors(event.target.value)} />
              </label>
              <label className="zg-label">Recorded physical unit
                <select value={factorUnit} onChange={(event) => filterFactorUnit(event.target.value)}>
                  <option value="">Any unit</option>
                  {Array.from(new Set(library.map(({ unit }) => unit))).map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
            </div>
            {suggested.map((option) => (
              <div key={option.key}>
                <button type="button" className="zg-link" onClick={() => setSource(option.key)}>Use {option.label} ({option.unit})</button>
                <small> {option.source}</small>
              </div>
            ))}
            {factorSearch.trim().length >= 3 && !suggested.length && <p>No matching factor in the library. Review the activity and unit or supply a documented custom factor.</p>}
          </details>
        )}
        {custom && (
          <>
            <div className="zg-pair">
              <label className="zg-label">
                Activity name
                <input
                  required
                  maxLength={70}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Purchased steel"
                />
              </label>
              <label className="zg-label">
                Scope
                <select
                  value={scope}
                  onChange={(e) => setScope(Number(e.target.value) as Scope)}
                >
                  {scopes.map((s) => (
                    <option key={s} value={s}>
                      Scope {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="zg-pair">
              <label className="zg-label">
                Unit
                <input
                  required
                  maxLength={20}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g. kg"
                />
              </label>
              <label className="zg-label">
                kg CO₂e per unit
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                />
              </label>
            </div>
            <label className="zg-label">
              Factor source and year
              <input
                required
                maxLength={150}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Dataset, supplier or study"
              />
            </label>
          </>
        )}
        <div className="zg-pair">
          <label className="zg-label">
            Quantity ({f.unit || "units"})
            <input
              type="number"
              min="0"
              max="1000000000000"
              required
              step="any"
              inputMode="decimal"
              placeholder="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </label>
          <label className="zg-label">
            Activity date
            <input
              type="date"
              required
              min="2019-04-01"
              max={today()}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (
                  source === "saved" &&
                  f.key === "grid" &&
                  yearOf(e.target.value) !== year
                )
                  setSource("grid");
              }}
            />
          </label>
        </div>
        <div className="zg-pair zg-references">
          <label className="zg-label">
            Facility
            <input
              value={site}
              maxLength={80}
              onChange={(e) => setSite(e.target.value)}
              placeholder="Required for issued reports"
            />
          </label>
          <label className="zg-label">
            Note or reference
            <input
              value={note}
              maxLength={160}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Invoice or meter ID"
            />
          </label>
        </div>
        <div className="zg-result">
          <span className={"zg-tag s" + f.scope}>Scope {f.scope}</span>
          <h2>
            {readonly
              ? precise(item.kg)
              : result === null
                ? "—"
                : precise(result)}{" "}
            <small>
              kg {f.source.startsWith("CEA India v22") ? "CO₂" : "CO₂e"}
            </small>
          </h2>
          <p>
            {f.rate == null
              ? "Enter a factor to calculate emissions."
              : `${quantity || "Quantity"} × ${f.rate} kg ${f.source.startsWith("CEA India v22") ? "CO₂" : "CO₂e"}/${f.unit || "unit"}`}
          </p>
          <p>
            {f.key !== "custom" && f.source.startsWith("CEA India v22") ? (
              <a href={ceaUrl} target="_blank" rel="noreferrer">
                {f.source} ↗
              </a>
            ) : f.key !== "custom" && f.source.startsWith("UK DESNZ 2025") ? (
              <a href={desnzUrl} target="_blank" rel="noreferrer">
                {f.source} · UK proxy ↗
              </a>
            ) : (
              f.source
            )}
          </p>
        </div>
        {f.key.startsWith("cea-") && (
          <p>
            Use the gross energy content of fuel consumed to generate power, in
            GJ. Do not count that fuel twice.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {!item && !w.canEdit ? (
          <p>
            {w.role === "viewer" ? "Viewer access." : "Read-only workspace."}{" "}
            You can calculate an estimate here, but cannot save it.
          </p>
        ) : readonly ? (
          <p>
            Read-only record · {item?.status.replace(/_/g, " ")}{" "}
            {item?.end !== item?.date && item?.end ? "through " + item.end : ""}
          </p>
        ) : (
          <div className="zg-between">
            {item ? (
              <button
                type="button"
                className="zg-btn danger-light"
                onClick={() => setRemoving(true)}
              >
                <Trash2 size={15} />
                Delete
              </button>
            ) : (
              <WorkspaceLink
                to="/data-import"
                className="zg-link"
                onClick={inline ? undefined : onDone}
              >
                <Upload size={16} />
                Import CSV
              </WorkspaceLink>
            )}
            <button className="zg-btn primary" disabled={busy}>
              {item
                ? "Save changes"
                : inline
                  ? "Save activity"
                  : "Add activity"}
              <ArrowRight size={16} />
            </button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
export function Calculator({ w }: { w: Workspace }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (
    <div className="zg-columns">
      <section className="zg-card zg-pad">
        <h2>Calculate emissions</h2>
        <p>
          Enter one activity and check the estimate before saving it to {w.name}
          .
        </p>
        <ActivityForm
          w={w}
          initial={params.get("factor")}
          estimate={w.estimate?.year === w.year ? w.estimate : undefined}
          onDone={() => navigate(w.link("/activity"))}
          inline
        />
      </section>
      <aside className="zg-stack">
        <div className="zg-card zg-pad zg-stack">
          <h2>What to include</h2>
          {[
            "Fuel burned by your company and leaks from equipment you control.",
            "Electricity bought from the grid. Use kWh from your bill.",
            "Other value chain activities, such as business travel or third-party freight.",
          ].map((t, i) => (
            <div key={i}>
              <b className={"zg-tag s" + (i + 1)}>Scope {i + 1}</b>
              <p>{t}</p>
            </div>
          ))}
          <WorkspaceLink to="/factors" className="zg-link">
            Explore emission factors <ArrowRight size={16} />
          </WorkspaceLink>
        </div>
        <div className="zg-card zg-pad">
          <h2>Monthly or annual data?</h2>
          <p>
            Use one row per bill or trip. An annual entry counts toward the
            single month you select. Avoid entering the same consumption twice.
          </p>
        </div>
      </aside>
    </div>
  );
}

export function ActivityList({
  rows,
  edit,
  recent = false,
}: {
  rows: Item[];
  edit: (item: Item) => void;
  recent?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(25);
  const scope = recent ? "" : params.get("scope") || "";
  const filtered = rows.filter(
    (row) =>
      (!scope || String(row.factor.scope) === scope) &&
      [row.factor.label, row.site, row.note, row.factor.category, row.date]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="zg-card zg-log">
      {recent ? (
        <div className="zg-between">
          <h2>Recent activity</h2>
          <WorkspaceLink className="zg-link" to="/activity">
            View all <ArrowRight size={16} />
          </WorkspaceLink>
        </div>
      ) : (
        <>
          <div className="zg-between zg-flex-wrap">
            <label className="zg-search">
              <Search size={17} />
              <input
                type="search"
                aria-label="Search activities"
                placeholder="Search activities or facilities"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label className="zg-label">
              <select
                aria-label="Filter scope"
                value={scope}
                onChange={(e) =>
                  setParams(e.target.value ? { scope: e.target.value } : {})
                }
              >
                <option value="">All scopes</option>
                {scopes.map((s) => (
                  <option key={s} value={s}>
                    Scope {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p>
            {activityCount(filtered.length)} · {precise(sum(filtered) / 1000)}{" "}
            tCO₂e
          </p>
        </>
      )}
      {filtered.length ? (
        <div className="zg-scroll">
          <table>
            <thead>
              <tr>
                <th>Activity</th>
                <th>Date</th>
                <th>Scope</th>
                <th>Quantity</th>
                <th>Emissions (tCO₂e)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, recent ? 5 : limit).map((r) => (
                <tr key={r.id} onClick={() => edit(r)}>
                  <td>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        edit(r);
                      }}
                    >
                      {r.factor.label}
                    </button>
                    <small>
                      {r.site || r.factor.category}
                      {r.status !== "draft" ? " · " + r.status : ""}
                    </small>
                  </td>
                  <td>{dateLabel(r.date)}</td>
                  <td>
                    <span className={"zg-tag s" + r.factor.scope}>
                      Scope {r.factor.scope}
                    </span>
                  </td>
                  <td>
                    {precise(r.quantity)} {r.factor.unit}
                  </td>
                  <td>{precise(r.kg / 1000)}</td>
                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="zg-empty">
          <FileText />
          No matching activities for this period.
        </div>
      )}
      {!recent && filtered.length > limit && (
        <button className="zg-btn" onClick={() => setLimit(limit + 25)}>
          Show more
        </button>
      )}
    </section>
  );
}
