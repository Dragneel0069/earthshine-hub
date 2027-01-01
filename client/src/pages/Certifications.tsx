import {
  ArrowRight,
  ArrowUpRight,
  FileCheck2,
  Fingerprint,
  Search,
} from "lucide-react";
import { Link } from "react-router-dom";
import { ResourcePage } from "@/inventory/Platform";

export default function Certifications() {
  return (
    <ResourcePage
      title="How to check a carbon report"
      description="Check report status and PDF integrity, review the calculation and understand the scope of an independent verification statement."
    >
      <div className="lp-center">
        <div className="lp-kicker">Report verification</div>
        <h1>What can you verify?</h1>
        <p>
          ZeroGraph records the issued version and checks the PDF signature. A
          match tells you the file is intact. It cannot establish whether the
          underlying bills are accurate or every site was included.
        </p>
        <Link className="lp-button" to="/verify">
          Check a report <ArrowRight size={17} />
        </Link>
      </div>
      <div className="lp-trio lp-steps">
        <article>
          <span className="lp-icon">
            <Fingerprint />
          </span>
          <h3>Check the file</h3>
          <p>
            Scan the QR code or enter the report ID. Check the issue date,
            version and current status. Select the original PDF to compare it
            with the registry in your browser. Drafts and samples have no
            registry entry.
          </p>
          <Link className="lp-link" to="/verify">
            Open the registry <ArrowRight />
          </Link>
        </article>
        <article>
          <span className="lp-icon">
            <Search />
          </span>
          <h3>Trace the estimate</h3>
          <p>
            Ask the preparer for the facility list, exclusions and activity
            records. Match a quantity to its bill, check the factor’s year and
            units, then repeat the multiplication. Request an explanation for
            any proxy.
          </p>
          <Link className="lp-link" to="/assurance">
            Read about reporting standards <ArrowRight />
          </Link>
        </article>
        <article>
          <span className="lp-icon">
            <FileCheck2 />
          </span>
          <h3>Read the signed opinion</h3>
          <p>
            Independent assurance requires a separate engagement. Ask for the
            verifier’s signed statement and compare the period, sites, scopes
            and version. Read the assurance level, conclusion and any
            qualifications.
          </p>
          <a
            className="lp-link"
            href="https://www.iso.org/standard/66455.html"
            target="_blank"
            rel="noreferrer"
          >
            ISO 14064-3 overview <ArrowUpRight />
          </a>
        </article>
      </div>
      <section className="lp-box lp-guide-note">
        <h2>Check a verifier’s accreditation in India</h2>
        <p>
          Look up the verifier’s legal name in the National Accreditation Board
          for Certification Bodies directory. Open its current scope and confirm
          it covers the proposed work and sector. A listing alone says nothing
          about a particular ZeroGraph report.
        </p>
        <a
          className="lp-link"
          href="https://nabcb.qci.org.in/validation-and-verification-bodies/"
          target="_blank"
          rel="noreferrer"
        >
          NABCB directory <ArrowUpRight />
        </a>
      </section>
    </ResourcePage>
  );
}
