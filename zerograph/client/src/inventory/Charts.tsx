import { WorkspaceLink } from "./WorkspaceLink";
import { useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  Factory,
  Info,
  Layers3,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  change,
  format,
  fy,
  activityCount,
  precise,
  scopeNames,
  scopes,
  tonnes,
  type Summary,
} from "./model";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function Spark({ values, index }: { values: number[]; index: number }) {
  const max = Math.max(...values),
    min = Math.min(...values);
  if (!max) return null;
  const points = values.map((value, i) => [
    i * 10,
    38 - ((value - min) / (max - min || 1)) * 32,
  ]);
  const line = points
    .map(([x, y], i) =>
      i === 0
        ? `M0 ${y}`
        : `C${x - 6} ${points[i - 1][1]} ${x - 4} ${y} ${x} ${y}`,
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 110 52"
      className="zg-spark"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={"g" + index} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".26" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + " L110 52 L0 52 Z"} fill={`url(#g${index})`} />
      <path
        d={line}
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Overview({
  summary: s,
  previous,
}: {
  summary: Summary;
  previous: Summary;
}) {
  const diff = change(s, previous);
  const Arrow = diff < 0 ? TrendingDown : TrendingUp;
  return (
    <>
      <section className="zg-hero">
        <div className="zg-inline">
          Total emissions
          <Tooltip>
            <TooltipTrigger aria-label="About total emissions">
              <Info size={16} />
            </TooltipTrigger>
            <TooltipContent className="max-w-xs">
              Gross emissions across Scopes 1–3, in tonnes of CO₂ equivalent.
              Includes drafts and excludes rejected records. No offsets
              deducted.
            </TooltipContent>
          </Tooltip>
        </div>
        <div
          className="zg-figure"
          title={s.rows.length ? precise(s.total) + " kg CO₂e" : undefined}
        >
          {s.rows.length ? (
            <>
              {tonnes(s.total)} <span>tCO₂e</span>
            </>
          ) : (
            "—"
          )}
        </div>
        <div className="zg-inline zg-vs">
          {diff !== null ? (
            <>
              <strong className={diff > 0 ? "is-up" : ""}>
                <Arrow size={16} /> {format(Math.abs(diff))}%
              </strong>{" "}
              vs {fy(s.year - 1)}
            </>
          ) : s.rows.length ? (
            <>
              {activityCount(s.rows.length)} · {s.coverage} of 12 months with
              entries
            </>
          ) : (
            "Add your first activity to get started"
          )}
        </div>
      </section>
      <section className="zg-scope-row" aria-label="Emissions by scope">
        {scopes.map((scope, i) => {
          const Icon = [Factory, Zap, Layers3][i];
          const included = s.rows.some((row) => row.factor.scope === scope);
          return (
            <WorkspaceLink
              className={"zg-card zg-scope s" + scope}
              key={scope}
              to={"/activity?scope=" + scope}
            >
              <div className="zg-inline">
                <span className="zg-tile">
                  <Icon size={19} />
                </span>
                <h2>Scope {scope}</h2>
                <ArrowUpRight className="zg-arrow" size={17} />
              </div>
              <div className="zg-scope-body">
                <div>
                  <strong
                    title={
                      included ? precise(s.byScope[i]) + " kg CO₂e" : undefined
                    }
                  >
                    {included ? (
                      <>
                        {tonnes(s.byScope[i])} <small>tCO₂e</small>
                      </>
                    ) : (
                      <small>No entries</small>
                    )}
                  </strong>
                  <p>{scopeNames[i]}</p>
                </div>
                <Spark index={i} values={s.monthly.map((m) => m.values[i])} />
              </div>
            </WorkspaceLink>
          );
        })}
      </section>
      {s.rows.length > 0 && (
        <div className="zg-charts">
          <Trend summary={s} />
          <Sources summary={s} />
        </div>
      )}
    </>
  );
}

function Trend({ summary }: { summary: Summary }) {
  const [quarter, setQuarter] = useState(false);
  const [hidden, setHidden] = useState<number[]>([]);
  const monthly = summary.monthly;
  const periods = quarter
    ? [0, 1, 2, 3].map((q) => {
        const group = monthly.slice(q * 3, q * 3 + 3);
        return {
          label: "Q" + (q + 1),
          values: scopes.map((_, i) =>
            group.reduce((sum, m) => sum + m.values[i], 0),
          ),
          count: group.reduce((sum, m) => sum + m.count, 0),
        };
      })
    : monthly;
  const totals = periods.map((m) =>
    m.values.reduce((sum, n, i) => sum + (hidden.includes(i) ? 0 : n), 0),
  );
  const peak = Math.max(...totals) / 1000 || 4;
  const exp = 10 ** Math.floor(Math.log10(peak / 4));
  const step =
    [1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7.5, 8, 10].find(
      (n) => n * exp * 4 >= peak,
    ) * exp;
  return (
    <section className="zg-card zg-plot">
      <div className="zg-between">
        <h2>Emissions trend</h2>
        <label className="zg-pick small">
          <select
            value={quarter ? "q" : "m"}
            onChange={(e) => setQuarter(e.target.value === "q")}
            aria-label="Chart interval"
          >
            <option value="m">Monthly</option>
            <option value="q">Quarterly</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      <div className="zg-legend">
        {scopes.map((v, i) => (
          <button
            key={i}
            aria-pressed={!hidden.includes(i)}
            disabled={!hidden.includes(i) && hidden.length === 2}
            className={"s" + v}
            onClick={() =>
              setHidden(
                hidden.includes(i)
                  ? hidden.filter((n) => n !== i)
                  : [...hidden, i],
              )
            }
          >
            <i className="zg-dot" />
            Scope {v}
          </button>
        ))}
        <span>tCO₂e</span>
      </div>
      <div className="zg-chart">
        <div className="zg-y">
          {[4, 3, 2, 1, 0].map((n) => (
            <div key={n}>
              <span>{precise(n * step)}</span>
            </div>
          ))}
        </div>
        <div className="zg-bars">
          {periods.map((p, j) => (
            <div
              key={p.label}
              className="zg-col"
              tabIndex={0}
              aria-label={
                p.label +
                " " +
                (p.count ? precise(totals[j] / 1000) + " tonnes" : "No records")
              }
            >
              {p.values.map((kg, i) =>
                !hidden.includes(i) && kg > 0 ? (
                  <div
                    key={i}
                    className={"zg-bar s" + (i + 1)}
                    style={{ height: (kg / (step * 4000)) * 100 + "%" }}
                  />
                ) : null,
              )}
              <span>{p.label}</span>
              <div
                className={
                  "zg-hover " +
                  (j < periods.length / 3
                    ? "first"
                    : j >= periods.length * 0.67
                      ? "last"
                      : "")
                }
              >
                <b>
                  {p.label} ·{" "}
                  {p.count ? tonnes(totals[j]) + " tCO₂e" : "No records"}
                </b>
                {p.count > 0 &&
                  p.values.map(
                    (kg, i) =>
                      !hidden.includes(i) && (
                        <div className="zg-between" key={i}>
                          Scope {i + 1}
                          <span>{tonnes(kg)}</span>
                        </div>
                      ),
                  )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
const palette = [
  "#128764",
  "#5B9BFA",
  "#A185F6",
  "#F5B451",
  "#65CABA",
  "#DB7AB8",
  "#648095",
  "#ACE171",
];
export function Sources({ summary: s }: { summary: Summary }) {
  const [mode, setMode] = useState("Source");
  const [focus, setFocus] = useState(-1);
  const data = (
    mode === "Source"
      ? s.categories
      : scopes.map((v, i) => ({ label: "Scope " + v, kg: s.byScope[i] }))
  ).filter((row) => row.kg > 0);
  const parts =
    data.length > 7
      ? [
          ...data.slice(0, 6),
          {
            label: "Other sources",
            kg: data.slice(6).reduce((n, v) => n + v.kg, 0),
          },
        ]
      : data;
  const colors =
    mode === "Source"
      ? palette
      : parts.map((p) => `var(--s${p.label.slice(-1)})`);
  let start = 0;
  return (
    <section className="zg-card zg-sources">
      <div className="zg-between">
        <h2>Emissions breakdown</h2>
        <label className="zg-pick small">
          <select
            aria-label="Breakdown by"
            value={mode}
            onChange={(e) => {
              setFocus(-1);
              setMode(e.target.value);
            }}
          >
            <option>Source</option>
            <option>Scope</option>
          </select>
          <ChevronDown size={14} />
        </label>
      </div>
      {!s.total ? (
        <div className="zg-empty">No emissions in this period</div>
      ) : (
        <div className="zg-ring-wrap">
          <div className="zg-ring">
            <svg viewBox="0 0 120 120" aria-hidden>
              {parts.map(({ kg, label }, i) => {
                const share = (kg / s.total) * 100;
                const space =
                  parts.length === 1 ? 0 : Math.min(0.68, share / 3);
                const offset = -start - space / 2;
                start += share;
                return (
                  <circle
                    key={label}
                    cx="60"
                    cy="60"
                    r="50"
                    pathLength="100"
                    fill="none"
                    stroke={colors[i]}
                    strokeWidth={focus === i ? 18 : 15}
                    transform="rotate(-90 60 60)"
                    strokeDashoffset={offset}
                    strokeDasharray={`${share - space} ${100 - share + space}`}
                    onMouseEnter={() => setFocus(i)}
                    onMouseLeave={() => setFocus(-1)}
                  />
                );
              })}
            </svg>
            <div>
              <strong>{tonnes(parts[focus]?.kg ?? s.total)}</strong>tCO₂e
            </div>
          </div>
          <div className="zg-source-list">
            {parts.map(({ label, kg }, i) => (
              <button
                key={label}
                style={{ "--accent": colors[i] } as CSSProperties}
                aria-label={label + " " + precise(kg / 1000) + " tonnes"}
                onMouseEnter={() => setFocus(i)}
                onMouseLeave={() => setFocus(-1)}
                onFocus={() => setFocus(i)}
                onBlur={() => setFocus(-1)}
                onClick={() => setFocus(i)}
              >
                <i className="zg-dot" />
                <span>{label}</span>
                <b>{format((kg / s.total) * 100)}%</b>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
