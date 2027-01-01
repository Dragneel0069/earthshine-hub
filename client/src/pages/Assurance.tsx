import { Link } from "react-router-dom";
import { PublicHeader } from "@/components/layout/PublicHeader";

export default function Assurance() {
  return (
    <>
      <PublicHeader />
      <main className="zg zg-center">
        <section className="zg-card zg-pad zg-stack">
          <h1>Inventory standards and report authenticity</h1>
          <p>ZeroGraph uses ISO 14064-1:2018 as the reference for organization-level greenhouse gas inventories. The reporting workflow records the inventory boundary, reporting period, emission sources, source evidence, exclusions and uncertainty.</p>
          <h2>Check an issued report</h2>
          <p>A second administrator reviews the submitted inventory before issuance. Scan the report’s QR code or enter its report ID to confirm its current status. You can also select the original PDF to verify its digital signature against the registry.</p>
          <h2>Independent verification</h2>
          <p>Independent verification under ISO 14064-3 is a separate engagement. If an eligible independent verifier provides a statement, review the actual statement and the scope it covers. A signed report establishes document authenticity. The verification statement establishes the extent of independent assurance.</p>
          <div className="zg-actions">
            <Link className="zg-btn primary" to="/verify">Verify an issued report</Link>
            <Link className="zg-btn" to="/contact?plan=Verification">Discuss independent verification</Link>
          </div>
          <p><a href="https://www.iso.org/standard/66453.html" target="_blank" rel="noreferrer">ISO 14064-1:2018 standard overview</a></p>
        </section>
      </main>
    </>
  );
}
