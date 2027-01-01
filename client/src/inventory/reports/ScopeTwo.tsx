import { useState } from "react";
import { resourceNumber } from "../../../supabase/functions/issue-inventory/resources.ts";
import { fmt, type Entry } from "./api";

const fields = [
  ["covered", "Contractually matched electricity (kWh)"],
  ["contractFactor", "Contractual factor (kg CO₂e / kWh)"],
  ["remainingFactor", "Factor for unmatched electricity (kg CO₂e / kWh)"],
] as const;

export function ScopeTwo({
  rows,
  apply,
  disabled,
}: {
  rows: Entry[];
  apply: (market: string, marketNote: string) => void;
  disabled: boolean;
}) {
  const [inputs, setInputs] = useState({ covered: "", contractFactor: "", remainingFactor: "" });
  const [basis, setBasis] = useState("");
  const [used, setUsed] = useState(false);
  const electricity = rows.filter((row) => row.factor.scope === 2);
  const supported = electricity.length > 0 && electricity.every(
    (row) => row.factor.unit.toLowerCase() === "kwh" && Number.isFinite(row.quantity) && row.quantity > 0,
  );
  const total = electricity.reduce((sum, row) => sum + row.quantity, 0);
  const covered = resourceNumber(inputs.covered);
  const contract = resourceNumber(inputs.contractFactor);
  const unmatched = resourceNumber(inputs.remainingFactor);
  const remainder = covered === null ? null : total - covered;
  const result =
    supported && covered !== null && remainder !== null && remainder >= 0 &&
    (!covered || contract !== null) && (!remainder || unmatched !== null)
      ? (covered * (contract ?? 0) + remainder * (unmatched ?? 0)) / 1000
      : null;
  const valid = result !== null && Number.isFinite(result);
  return (
    <details>
      <summary>Calculate market-based Scope 2 for purchased electricity</summary>
      {!supported ? (
        <p>The calculator requires Scope 2 electricity records in kWh. Use the manual total for other Scope 2 sources and mixed units.</p>
      ) : (
        <div className="zg-stack">
          <p>
            Recorded electricity for this inventory is {fmt(total)} kWh.
            Enter the weighted factors for each portion and document eligibility,
            market, vintage and sources. For unmatched electricity use the
            applicable residual mix or explain the permitted fallback.
          </p>
          <div className="rp-grid">
            {fields.map(([key, label]) => (
              <label key={key} className="zg-label">
                {label}
                <input type="number" min={0} max={key === "covered" ? total : undefined}
                  step="any" value={inputs[key]} disabled={disabled}
                  onChange={(event) => {
                    setUsed(false);
                    setInputs({ ...inputs, [key]: event.target.value });
                  }}
                />
              </label>
            ))}
          </div>
          <label className="zg-label">
            Instruments, factor sources and eligibility
            <textarea rows={2} maxLength={1000} value={basis} disabled={disabled}
              onChange={(event) => { setUsed(false); setBasis(event.target.value); }} />
          </label>
          <p role="status">
            {used
              ? "Copied into reporting setup. Save the setup to keep the result."
              : valid
                ? "Market-based total " + fmt(result) + " tCO₂e."
                : "Enter matched consumption between zero and the recorded total. Supply factors for each portion with electricity use."}
          </p>
          <div>
            <button
              type="button"
              className="zg-btn"
              disabled={disabled || !valid || !basis.trim() || used}
              onClick={() => {
                if (!valid || covered === null || remainder === null) return;
                const matched = covered ? covered + " kWh × " + contract : "0 kWh";
                const remaining = remainder ? remainder + " kWh × " + unmatched : "0 kWh";
                apply(
                  String(result),
                  "Market-based calculation for " + total + " kWh. Matched " + matched +
                  ". Unmatched " + remaining + ". Factors in kg CO₂e/kWh. " + basis.trim(),
                );
                setUsed(true);
              }}
            >
              Apply market-based total and basis
            </button>
          </div>
          <p>Recalculate if electricity quantities or factors change before issuing the report.</p>
        </div>
      )}
    </details>
  );
}
