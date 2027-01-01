import { Link } from "react-router-dom";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { demoYear, sample } from "@/inventory/sample";
import { fy, precise, scopeNames, summarize } from "@/inventory/model";

export default function PublicDemo() {
  const summary = summarize(sample(), demoYear);
  return (
    <>
      <PublicHeader />
      <main className="zg zg-center">
        <section className="zg-card zg-pad zg-stack">
          <h1>Explore a sample inventory</h1>
          <p>Verdant Labs · Fictional activities · {fy(demoYear)}</p>
          <div className="zg-result">
            <strong>{precise(summary.total / 1000)} tCO₂e</strong>
            <p>Illustrative organization footprint</p>
          </div>
          <div className="zg-scroll">
            <table>
              <caption>Sample annual emissions by scope</caption>
              <thead><tr><th>Scope</th><th>Reported tCO₂e</th></tr></thead>
              <tbody>{summary.byScope.map((kg, index) =>
                <tr key={index}><td>Scope {index + 1} · {scopeNames[index]}</td><td>{precise(kg / 1000)}</td></tr>,
              )}</tbody>
            </table>
          </div>
          <div className="zg-scroll">
            <table>
              <caption>Sample activity totals by month</caption>
              <thead><tr><th>Month</th><th>Activities</th><th>tCO₂e</th></tr></thead>
              <tbody>{summary.monthly.map((month) => (
                <tr key={month.label}><td>{month.label}</td><td>{month.count}</td>
                  <td>{precise(month.values.reduce((sum, kg) => sum + kg, 0) / 1000)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="zg-actions">
            <Link className="zg-btn primary" to="/free-estimate">Try your free estimate</Link>
            <Link className="zg-btn" to="/pricing">View subscription</Link>
            <Link className="zg-btn" to="/assurance">How to verify reports</Link>
          </div>
        </section>
      </main>
    </>
  );
}
