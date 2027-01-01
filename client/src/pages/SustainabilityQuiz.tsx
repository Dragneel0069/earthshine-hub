import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ResourcePage } from "@/inventory/Platform";

const checks = [
  [
    "Have you listed the sites and dates covered?",
    "Record the reporting period, which entities are included and why any sites were excluded.",
    "Reporting setup",
    "/reports",
  ],
  [
    "Can you trace each quantity to a record?",
    "Match activities to bills, invoices or logs. Mark estimates and describe the method used.",
    "Review activities",
    "/activity",
  ],
  [
    "Do the units, geography and year match?",
    "Check that the rate uses the same unit as the activity. Identify any proxy and explain why it was used.",
    "View reporting standards",
    "/assurance",
  ],
  [
    "Have you checked for gaps and duplicates?",
    "Compare the monthly activity log with meter and invoice periods. Look for overlapping dates and missing sites.",
    "Inspect the inventory",
    "/dashboard",
  ],
  [
    "Has another person reviewed the totals?",
    "Ask a colleague to recalculate a selection of entries. If independent assurance is required, obtain the signed opinion for this version.",
    "Understand verification",
    "/certifications",
  ],
];

export default function SustainabilityQuiz() {
  const [answers, setAnswers] = useState<number[]>([]);
  const next = checks.find((_, i) => !answers.includes(i));
  return (
    <ResourcePage
      title="Inventory review checklist"
      description="Check your inventory for gaps, duplicate records, unsupported factors and missing evidence before sharing a report."
    >
      <div className="lp-center">
        <div className="lp-kicker">Self-assessment</div>
        <h1>Can you support each figure?</h1>
        <p>
          Tick what you have checked. This list helps you plan a review and
          gives no certification or performance rating. Your selections clear
          when you leave.
        </p>
      </div>
      <div className="lp-review lp-article">
        {checks.map(([question, detail], i) => (
          <label key={question}>
            <input
              type="checkbox"
              checked={answers.includes(i)}
              onChange={(e) =>
                setAnswers(
                  e.target.checked
                    ? [...answers, i]
                    : answers.filter((n) => n !== i),
                )
              }
            />
            <span>
              <b>{question}</b>
              <span>{detail}</span>
            </span>
          </label>
        ))}
        <div className="lp-box lp-guide-note" aria-live="polite">
          <div className="lp-kicker">
            {answers.length} of {checks.length} checked
          </div>
          <h2>{next ? "Next step" : "Review your supporting records"}</h2>
          <p>
            {next?.[1] ??
              "Keep a copy of your sources, calculations, exclusions and review notes with the report. Your answers have not been independently assessed."}
          </p>
          <div className="lp-buttons">
            <Link className="lp-link" to={next?.[3] ?? "/reports"}>
              {next?.[2] ?? "Open reports"}
              <ArrowRight />
            </Link>
            <button
              className="lp-link"
              onClick={() => setAnswers([])}
              disabled={!answers.length}
            >
              Clear checklist
            </button>
          </div>
        </div>
      </div>
    </ResourcePage>
  );
}
