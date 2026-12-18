import { Link } from "react-router-dom";
import { ArrowRight, Files, Calculator, FileBarChart } from "lucide-react";
import { SEO } from "@/components/shared/SEO";

export default function Platform() {
  return (
    <div className="zg zg-platform">
      <SEO title="Carbon accounting for Indian businesses" url="/platform" />
      <header className="zg-between">
        <Link to="/" className="zg-brand">
          <img src="/mark.svg" alt="" />
          ZeroGraph
        </Link>
        <div className="zg-actions">
          <Link to="/login" className="zg-link">
            Sign in
          </Link>
          <Link className="zg-btn primary" to="/">
            Open dashboard <ArrowRight size={15} />
          </Link>
        </div>
      </header>
      <main>
        <section className="zg-hero">
          <h1>
            From monthly bills
            <br />
            to a carbon report.
          </h1>
          <p>
            Measure emissions across Scope 1, 2 and 3 for your business, with
            Indian grid factors and April–March reporting.
          </p>
          <div className="zg-actions">
            <Link className="zg-btn" to="/">
              Explore dashboard <ArrowRight size={16} />
            </Link>
            <Link to="/calculator">Try calculator</Link>
          </div>
        </section>
        <div className="zg-scope-row">
          {[
            [
              Files,
              "Gather your data",
              "Import a spreadsheet of fuel, electricity, waste and travel records. Catch duplicate rows and mismatched units before saving.",
              "/data-import",
            ],
            [
              Calculator,
              "Trace the calculation",
              "See the source, unit and year behind each factor. Use your own documented rate when it fits your operation better.",
              "/factors",
            ],
            [
              FileBarChart,
              "Share your footprint",
              "Download a PDF for your next review and a CSV with every activity. See which months still need data.",
              "/reports",
            ],
          ].map(([Icon, title, text, to]) => (
            <Link
              key={String(title)}
              className="zg-card zg-pad zg-stack"
              to={String(to)}
            >
              <Icon />
              <h2>{String(title)}</h2>
              <p>{String(text)}</p>
              <ArrowRight size={18} />
            </Link>
          ))}
        </div>
        <section id="pilot" className="zg-card zg-pad zg-stack">
          <h2>Plan a reporting pilot</h2>
          <p>
            Start with one facility or a business unit. Tell us about your
            sources, the number of sites and your reporting deadline. We’ll use
            that to scope your pilot.
          </p>
          <div className="zg-actions">
            <a
              className="zg-btn primary"
              href="mailto:info@zerograph.in?subject=Carbon%20reporting%20pilot"
            >
              Request a pilot <ArrowRight size={16} />
            </a>
            <Link className="zg-link" to="/signup">
              Create account
            </Link>
          </div>
        </section>
      </main>
      <footer className="zg-between">
        <span>ZeroGraph · info@zerograph.in</span>
        <span>
          <Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link>
        </span>
      </footer>
    </div>
  );
}
