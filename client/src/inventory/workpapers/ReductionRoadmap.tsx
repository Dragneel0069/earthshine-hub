import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { download } from "../csv";
import { fy, precise, type Summary } from "../model";
import type { Workspace } from "../useWorkspace";
import { Action } from "../reports/Shared";
import { optionalAmount, projectEconomics, required, roadmap } from "./calculations";
import { TextField } from "./fields";
import { useWorkpaper } from "./useWorkpaper";

const text = z.string().max(180);
const statuses = ["Proposed", "Approved", "In progress", "Complete"] as const;
const projectSchema = z.object({
  title: text, owner: text, status: z.enum(statuses), start: text, investment: text,
  annualCost: text, annualSavings: text, tonnes: text, actual: text, basis: z.string().max(1000),
});
const projectsSchema = z.object({ projects: z.array(projectSchema).max(100), horizon: z.union([z.literal(3), z.literal(5), z.literal(10)]) });
type Project = z.infer<typeof projectSchema>;
const blank = (year: number): Project => ({
  title: "", owner: "", status: "Proposed", start: String(year + 1),
  investment: "", annualCost: "", annualSavings: "", tonnes: "", actual: "", basis: "",
});
const initial = (): z.infer<typeof projectsSchema> => ({ projects: [], horizon: 5 });

export function ReductionRoadmap({ w, summary }: { w: Workspace; summary: Summary }) {
  const { state, set, save, canEdit } = useWorkpaper(w, "reduction-projects", projectsSchema, initial);
  const [error, setError] = useState("");
  const baseline = summary.rows.length ? summary.total / 1000 : null;
  const calculate = () => {
    const projects = state.projects.map((project, index) => {
      try {
        required(project.title, "the project name");
        required(project.owner, "the project owner");
        required(project.basis, "the assumptions and evidence basis");
        const start = Number(project.start);
        if (!/^\d{4}$/.test(project.start) || start <= w.year || start > 2100)
          throw Error("Enter the first full operating FY after the baseline year.");
        const economics = projectEconomics(project);
        return { ...project, ...economics, start,
          actual: optionalAmount(project.actual, "Measured annual avoidance") };
      } catch (cause) {
        throw Error("Project " + (index + 1) + " · " + (cause instanceof Error ? cause.message : "Check the inputs."));
      }
    });
    const committed = projects.filter(({ status }) => status !== "Proposed")
      .map(({ start, tonnes, net }) => ({ start, tonnes, net }));
    return { projects, timeline: roadmap(w.year, baseline, committed, state.horizon) };
  };
  type Results = ReturnType<typeof calculate>;
  const [results, setResults] = useState<Results>();
  function revise(next: typeof state) {
    set(next);
    setResults(undefined);
    setError("");
  }
  return (
    <section className="zg-card zg-pad zg-stack rp">
      <h2>Reduction projects and roadmap</h2>
      <p>Use {fy(w.year)} as the baseline. Record expected annual savings and emissions reductions per project. The roadmap includes approved, in-progress and complete projects from their first full operating year. Check projects for overlapping savings before using the projection.</p>
      <p>Baseline {baseline === null ? "awaiting inventory activities" : precise(baseline) + " tCO₂e"}. All financial inputs are in INR.</p>
      <fieldset className="zg-stack" disabled={!canEdit}>
        {state.projects.map((project, index) => {
          function patch(value: Partial<Project>) {
            revise({ ...state, projects: state.projects.map((row, i) => i === index ? { ...row, ...value } : row) });
          }
          return (
            <fieldset key={index} className="rp-item zg-stack">
              <legend>Reduction project {index + 1}</legend>
              <div className="rp-grid">
                <TextField label="Project name" value={project.title} update={(title) => patch({ title })} />
                <TextField label="Project owner" value={project.owner} update={(owner) => patch({ owner })} />
                <label className="zg-label">Project status
                  <select value={project.status} onChange={(event) => patch({ status: event.target.value as Project["status"] })}>
                    {statuses.map((status) => <option key={status}>{status}</option>)}
                  </select>
                </label>
                <TextField label="First full operating FY (start year)" value={project.start} update={(start) => patch({ start })} />
                <TextField label="Upfront investment (INR)" type="number" value={project.investment} update={(investment) => patch({ investment })} />
                <TextField label="Annual operating cost (INR)" type="number" value={project.annualCost} update={(annualCost) => patch({ annualCost })} />
                <TextField label="Annual gross savings (INR)" type="number" value={project.annualSavings} update={(annualSavings) => patch({ annualSavings })} />
                <TextField label="Expected annual avoidance (tCO₂e)" type="number" value={project.tonnes} update={(tonnes) => patch({ tonnes })} />
                <TextField label="Measured annual avoidance (optional tCO₂e)" type="number" value={project.actual} update={(actual) => patch({ actual })} />
                <TextField label="Assumptions and measurement basis" multiline maxLength={1000} value={project.basis} update={(basis) => patch({ basis })} />
              </div>
              <div><button className="zg-link" onClick={() => revise({ ...state, projects: state.projects.filter((_, i) => i !== index) })}>Remove project {index + 1}</button></div>
            </fieldset>
          );
        })}
        <div className="rp-row">
          <label className="zg-label">Roadmap horizon 
            <select value={state.horizon} onChange={(event) => revise({ ...state, horizon: Number(event.target.value) as typeof state.horizon })}>
              {[3, 5, 10].map((years) => <option key={years} value={years}>{years} years</option>)}
            </select>
          </label>
          <button className="zg-btn" disabled={state.projects.length >= 100}
            onClick={() => revise({ ...state, projects: [...state.projects, blank(w.year)] })}>Add reduction project</button>
          <button className="zg-btn" onClick={() => save()}>Save project drafts</button>
        </div>
      </fieldset>
      <div><button className="zg-btn primary" disabled={!state.projects.length} onClick={() => {
        setError("");
        try { setResults(calculate()); }
        catch (cause) { setResults(undefined); setError(cause instanceof Error ? cause.message : "Check project values."); }
      }}>Calculate reduction roadmap</button></div>
      {error && <p role="alert">{error}</p>}
      {results && (
        <>
          <p>First operating-year ROI divides annual net savings less upfront investment by upfront investment. Simple payback uses annual net savings. Estimates exclude financing, discounting and taxes.</p>
          <div className="zg-scroll">
            <table>
              <caption>Project economics and results</caption>
              <thead><tr><th>Project</th><th>Net annual savings (INR)</th><th>Payback (years)</th><th>First-year ROI</th><th>Expected / measured tCO₂e</th></tr></thead>
              <tbody>{results.projects.map((project, index) => (
                <tr key={index}><td>{project.title} · {project.status}</td><td>{precise(project.net)}</td>
                  <td>{project.payback === null ? "—" : precise(project.payback)}</td>
                  <td>{project.roi === null ? "—" : precise(project.roi) + "%"}</td>
                  <td>{precise(project.tonnes)} / {project.actual === null ? "—" : precise(project.actual)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="zg-scroll">
            <table>
              <caption>Planned annual reduction against a flat inventory baseline</caption>
              <thead><tr><th>Financial year</th><th>Avoided tCO₂e</th><th>Projected tCO₂e</th><th>Annual net savings (INR)</th></tr></thead>
              <tbody>{results.timeline.map((row) => (
                <tr key={row.year}><td>{fy(row.year)}</td><td>{precise(row.avoided)}</td>
                  <td>{row.exceedsBaseline ? "Exceeds baseline. Review overlaps." : row.projected === null ? "—" : precise(row.projected)}</td>
                  <td>{precise(row.net)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div><Action run={async () => {
            await w.verifyExport();
            const encode = (rows: (number | string)[][]) => Papa.unparse(rows, { escapeFormulae: /^\s*[=+@-]|^[\t\r]/ });
            download("ZeroGraph-reduction-projects.csv", encode([
              ["Project", "Owner", "Status", "First operating FY", "Upfront INR", "Annual cost INR", "Gross annual savings INR",
                "Net annual savings INR", "Payback years", "First-year ROI %", "Expected tCO2e/year", "Measured tCO2e/year", "Basis"],
              ...results.projects.map((p) => [p.title, p.owner, p.status, fy(p.start), p.investment, p.annualCost, p.annualSavings,
                p.net, p.payback ?? "", p.roi ?? "", p.tonnes, p.actual ?? "", p.basis]),
            ]));
          }}>Download reduction projects CSV</Action></div>
        </>
      )}
      <p>Project drafts are stored in this browser. Measured results remain separate from the projection.</p>
    </section>
  );
}
