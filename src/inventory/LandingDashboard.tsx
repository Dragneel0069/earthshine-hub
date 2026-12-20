import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  BookOpen,
  ArrowLeft,
  ChevronDown,
  Cloud,
  Factory,
  Truck,
  Zap,
} from "lucide-react";
import { Spark } from "./Charts";
import {
  ceaUrl,
  factors,
  format,
  fy,
  scopes,
  tonnes,
  years,
  type Summary,
} from "./model";

export const exampleCompany = "Verdant Labs";
const metrics = [
  { name: "Total emissions", icon: Cloud, color: "#048360" },
  { name: "Scope 1", icon: Factory, color: "#0baa77" },
  { name: "Scope 2", icon: Zap, color: "#397fea" },
  { name: "Scope 3", icon: Truck, color: "#9162df" },
];

function trend(summary: Summary, index: number, quarterly: boolean) {
  const months = summary.monthly.map((m) =>
    index === 0 ? m.values.reduce((sum, x) => sum + x, 0) : m.values[index - 1],
  );
  return quarterly
    ? [0, 3, 6, 9].map((i) => months[i] + months[i + 1] + months[i + 2])
    : months;
}

function Trend({ summary, metric }: { summary: Summary; metric: number }) {
  const [quarterly, setQuarterly] = useState(false);
  const [active, setActive] = useState<number>();
  const points = trend(summary, metric, quarterly);
  const ceiling = Math.ceil(Math.max(...points) / 10000) * 10000;
  const labels = quarterly
    ? ["Q1", "Q2", "Q3", "Q4"]
    : summary.monthly.map((m) => m.label);
  const color = metrics[metric].color;
  return (
    <div className="lp-trend">
      <div className="lp-row">
        <h3>
          {metric ? metrics[metric].name : "Emissions"} over time{" "}
          <small>(tCO₂e)</small>
        </h3>
        <div className="lp-segment">
          {["Monthly", "Quarterly"].map((name, i) => (
            <button
              key={name}
              aria-pressed={quarterly === !!i}
              onClick={() => {
                setQuarterly(!!i);
                setActive(undefined);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="lp-plot" onMouseLeave={() => setActive(undefined)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} style={{ bottom: i * 25 + "%" }}>
            {format((i * ceiling) / 4000, (i * ceiling) % 4000 ? 1 : 0)}
          </span>
        ))}
        {points.map((value, i) => {
          const scaled = value / ceiling;
          return (
            <button
              type="button"
              key={labels[i]}
              aria-label={labels[i] + " " + format(value / 1000, 1) + " tCO₂e"}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(undefined)}
              onClick={() => setActive(i)}
            >
              <span
                className="lp-bar"
                key={metric + "-" + summary.year}
                style={{
                  height: scaled * 100 + "%",
                  animationDelay: i * 26 + "ms",
                }}
              >
                {metric === 0 ? (
                  scopes
                    .slice()
                    .reverse()
                    .map((scope) => (
                      <i
                        key={scope}
                        style={{
                          height:
                            (trend(summary, scope, quarterly)[i] / value) *
                              100 +
                            "%",
                          backgroundColor: metrics[scope].color,
                        }}
                      />
                    ))
                ) : (
                  <i style={{ height: "100%", backgroundColor: color }} />
                )}
              </span>
              <small>{labels[i]}</small>
              {active === i && (
                <strong style={{ bottom: scaled * 100 + "%" }}>
                  {format(value / 1000, 1)} tCO₂e
                </strong>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Only chart published years. The calculator can also use a prior year as a proxy.
const series = years()
  .reverse()
  .flatMap((year) => {
    const grid = factors(year).find((f) => f.key === "grid");
    return grid?.rate != null && !grid.source.includes("(proxy)")
      ? [{ year, rate: grid.rate }]
      : [];
  });

function GridHistory({
  onDemo,
  onYear,
  year,
}: {
  onDemo: () => void;
  onYear: (year: number) => void;
  year: number;
}) {
  const point =
    series.find((p) => p.year === year) ?? series[series.length - 1];
  return (
    <div className="lp-window" id="overview">
      <section
        className="lp-screen lp-reference"
        aria-label="India grid electricity factors"
      >
        <div className="lp-row">
          <div className="lp-flex">
            <ChartNoAxesCombined aria-hidden size={22} />
            <h2>India’s grid electricity factor</h2>
          </div>
          <a className="lp-link" href={ceaUrl} target="_blank" rel="noreferrer">
            CEA database v22 · Annexure I <ArrowUpRight size={16} />
          </a>
        </div>
        <div className="lp-grid-history">
          <div>
            <h3>
              Weighted average by financial year <small>kg CO₂/kWh</small>
            </h3>
            <div
              className="lp-years"
              role="group"
              aria-label="Select a published financial year"
            >
              {series.map(({ year, rate }) => (
                <button
                  key={year}
                  aria-pressed={point.year === year}
                  onClick={() => onYear(year)}
                  aria-label={fy(year) + ", " + format(rate, 3) + " kg CO₂/kWh"}
                >
                  <span style={{ height: rate * 100 + "%" }}>
                    <b>{format(rate, 3)}</b>
                  </span>
                  <small>{fy(year).slice(5)}</small>
                </button>
              ))}
            </div>
          </div>
          <div className="lp-grid-detail" aria-live="polite">
            <div className="lp-flex">
              <Zap size={16} />
              Scope 2 · {fy(point.year)}
            </div>
            <strong>
              {format(point.rate, 3)} <small>kg CO₂/kWh</small>
            </strong>
            <p>
              Multiply the kWh on your bill by this rate to estimate CO₂ from
              purchased grid power.
            </p>
            <Link className="lp-link" to="/#estimate">
              Try your bill <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
        <div className="lp-row lp-caption">
          <span>
            <BookOpen size={15} />
            Central Electricity Authority, India · Includes renewables · CO₂
            only
          </span>
          <button className="lp-link" onClick={onDemo}>
            Preview fictional dashboard <ArrowUpRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}

export function DashboardPreview({
  summaries,
  year,
  onYear,
}: {
  summaries: Summary[];
  year: number;
  onYear: (year: number) => void;
}) {
  const [period, setPeriod] = useState(0);
  const [metric, setMetric] = useState(0);
  const [showDemo, setShowDemo] = useState(false);
  if (!showDemo)
    return (
      <GridHistory
        year={year}
        onYear={onYear}
        onDemo={() => setShowDemo(true)}
      />
    );
  const s = summaries[period];
  const values = [s.total, ...s.byScope];
  const shares = s.byScope.map((v) => (100 * v) / s.total);
  return (
    <div className="lp-window" id="overview">
      <div className="lp-screen">
        <div className="lp-row lp-screen-head">
          <div className="lp-flex">
            <ChartNoAxesCombined aria-hidden size={22} />
            <h2>Emissions overview</h2>
            <span className="lp-demo">Fictional data</span>
          </div>
          <label className="lp-period">
            <CalendarDays size={15} />
            {fy(s.year)}
            <ChevronDown size={14} />
            <select
              aria-label="Demo financial year"
              value={period}
              onChange={(e) => setPeriod(Number(e.target.value))}
            >
              {summaries.map((row, i) => (
                <option key={row.year} value={i}>
                  {fy(row.year)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="lp-metrics">
          {metrics.map(({ name, icon: Icon, color }, i) => (
            <button
              type="button"
              key={name}
              aria-pressed={i === metric}
              onClick={() => setMetric(i === metric ? 0 : i)}
              style={{ "--tint": color } as React.CSSProperties}
            >
              <span className="lp-metric-name">
                <Icon size={16} />
                {name}
              </span>
              <span className="lp-metric-value">
                {tonnes(values[i])} <small>tCO₂e</small>
              </span>
              <Spark values={trend(s, i, false)} index={10 + i} />
            </button>
          ))}
        </div>
        <div className="lp-charts">
          <Trend summary={s} metric={metric} />
          <div className="lp-split">
            <h3>Emissions by scope</h3>
            <div className="lp-flex">
              <div
                className="lp-ring"
                style={{
                  background: `conic-gradient(${metrics[1].color} 0 ${shares[0] - 0.5}%, white ${shares[0] - 0.5}% ${shares[0]}%, ${metrics[2].color} ${shares[0]}% ${100 - shares[2] - 0.5}%, white ${100 - shares[2] - 0.5}% ${100 - shares[2]}%, ${metrics[3].color} ${100 - shares[2]}% 99.5%, white 99.5%)`,
                }}
              >
                <span>
                  {metric ? format(shares[metric - 1], 1) + "%" : s.rows.length}
                  <small>{metric ? "Scope " + metric : "activities"}</small>
                </span>
              </div>
              <div>
                {shares.map((v, i) => (
                  <button
                    key={i}
                    aria-pressed={metric === i + 1}
                    onClick={() => setMetric(metric === i + 1 ? 0 : i + 1)}
                  >
                    <i style={{ background: metrics[i + 1].color }} />
                    Scope {i + 1}
                    <b>{format(v, 1)}%</b>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="lp-row lp-caption">
          <button className="lp-link" onClick={() => setShowDemo(false)}>
            <ArrowLeft size={15} /> Back to CEA data
          </button>
          <span>{exampleCompany} · Fictional inventory</span>
          <Link to="/demo">
            Open full demo <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </div>
  );
}
