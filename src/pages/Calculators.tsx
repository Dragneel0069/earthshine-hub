import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { ResourcePage } from "@/inventory/Platform";
import {
  calculate,
  ceaUrl,
  currentYear,
  desnzUrl,
  factors,
  fy,
  precise,
  scopes,
  years,
} from "@/inventory/model";

const groups = [
  ["Plant and fleet", ["diesel", "petrol", "gas", "lpg", "r410a"]],
  ["Electricity", ["grid"]],
  ["Transport", ["freight", "car", "rail", "flight"]],
  ["Materials and waste", ["paper", "landfill"]],
] as const;

export default function Calculators() {
  const [year, setYear] = useState(currentYear());
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const library = factors(year);
  const results = library
    .filter((f) => inputs[f.key])
    .map((f) => {
      try {
        return { ...f, kg: calculate(Number(inputs[f.key]), f.rate) };
      } catch {
        return { ...f, kg: null };
      }
    });
  const invalid = results.some((f) => f.kg === null);
  const total = results.reduce((sum, f) => sum + f.kg, 0);
  return (
    <ResourcePage
      title="Industrial activity calculator"
      description="Estimate emissions for energy, transport, materials and waste using recorded quantities and published factors."
    >
      <div className="lp-center">
        <div className="lp-kicker">Industrial activity calculator</div>
        <h1>Calculate from site records</h1>
        <p>
          Enter totals for the same financial year. Leave unknown activities
          blank. Each row shows the rate and source used. The subtotal covers
          only the activities you enter.
        </p>
      </div>
      <div className="lp-tools">
        <form id="activities" onSubmit={(e) => e.preventDefault()}>
          <label>
            Financial year
            <select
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
          <a className="lp-link lp-mobile-only" href="#subtotal">
            View subtotal ↓
          </a>
          {groups.map(([name, keys]) => (
            <fieldset key={name}>
              <legend>{name}</legend>
              {keys.map((key) => {
                const f = library.find((f) => f.key === key)!;
                const result = results.find((r) => r.key === key);
                const grid = key === "grid";
                const unit = grid ? "CO₂" : "CO₂e";
                return (
                  <div key={key}>
                    <label>
                      {f.label} ({f.unit})
                      <input
                        value={inputs[key] ?? ""}
                        type="number"
                        step="any"
                        min="0"
                        max="1000000000000"
                        inputMode="decimal"
                        placeholder="Enter quantity"
                        onChange={(e) =>
                          setInputs({ ...inputs, [key]: e.target.value })
                        }
                      />
                    </label>
                    <p>
                      Scope {f.scope} · {f.rate} kg {unit}/{f.unit}
                    </p>
                    <a
                      className="lp-link"
                      href={grid ? ceaUrl : desnzUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {f.source}
                      {!grid && " · UK proxy"} <ArrowUpRight />
                    </a>
                    {result &&
                      (result.kg === null ? (
                        <p role="alert">
                          Enter a positive quantity in the indicated unit or
                          leave this field blank.
                        </p>
                      ) : (
                        <output>
                          {precise(result.kg)} kg {unit}
                        </output>
                      ))}
                  </div>
                );
              })}
            </fieldset>
          ))}
        </form>
        <aside id="subtotal" className="lp-box">
          <div aria-live="polite">
            <div className="lp-kicker">{fy(year)} · Subtotal</div>
            {invalid ? (
              <p>Correct the invalid quantities to calculate a subtotal.</p>
            ) : !results.length ? (
              <p>Enter a quantity to see an estimate.</p>
            ) : (
              <>
                <h2>{precise(total)} kg CO₂e</h2>
                {scopes.map((scope) => {
                  const rows = results.filter((r) => r.scope === scope);
                  return (
                    <p className="lp-row" key={scope}>
                      Scope {scope}
                      <b>
                        {rows.length
                          ? precise(rows.reduce((n, r) => n + r.kg, 0)) +
                            " kg " +
                            (scope === 2 ? "CO₂" : "CO₂e")
                          : "No entries"}
                      </b>
                    </p>
                  );
                })}
              </>
            )}
          </div>
          <p>
            India’s grid factor covers CO₂ only. UK rates are proxies outside
            the UK. For process emissions, enter a documented local factor in
            the inventory calculator.
          </p>
          <p>
            This estimate stays on this page. Changing the year recalculates the
            same quantities.
          </p>
          <Link
            to={"/calculator?factor=custom&year=" + year}
            className="lp-link"
          >
            Use a custom factor <ArrowRight />
          </Link>
          <div className="lp-buttons">
            <a className="lp-link lp-mobile-only" href="#activities">
              Back to inputs ↑
            </a>
            <Link className="lp-link" to="/methodology">
              Methodology
            </Link>
            <button
              className="lp-link"
              disabled={!results.length}
              onClick={() => setInputs({})}
            >
              Clear inputs
            </button>
          </div>
        </aside>
      </div>
    </ResourcePage>
  );
}
