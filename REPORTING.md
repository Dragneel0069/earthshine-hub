# Issuing a ZeroGraph inventory

Use [the public sample](https://zerograph.in/#report) to demonstrate the method. It contains synthetic activities. A buyer can use [the document registry](https://zerograph.in/verify) to check a real issued PDF without sending the file to the platform.

## From inventory to signed PDF

1. Sign in to the organization. The administrator should invite a second person as an editor in Settings. The editor prepares and submits the inventory. Only a different administrator can issue it. A single user can always export a draft.
2. In **Reports → Setup**, confirm the legal entity, reporting boundary, emissions sources and sites. Add expected sources that have no activity. A scheduled month counts once for a facility, source label and scope. Entering one utility invoice cannot cover another facility. Explain partial reporting years and irregular schedules. Save the schedule before submission.
3. Document the consolidation method, exclusions, uncertainties, gases, global warming potentials, comparison policy and reduction actions. For market-based electricity, retain the supporting contracts and explain the alternative total. Enter applicable turnover, PPP-adjusted revenue, output and staff figures. Screen all 15 Scope 3 categories.
4. In **Evidence**, choose each activity. Upload a redacted primary record or secondary source, or document the basis for an estimate. Select the value-chain category for each Scope 3 row. Custom factors must include a publication year. Each PDF, PNG or JPEG can be up to 4 MiB. Changing an activity invalidates its current link. Frozen versions retain earlier evidence.
5. Resolve coverage, calculation, duplicate, evidence and screening checks. Review the detailed draft. Under **Approval**, submit the version. The administrator opens the frozen inventory, reads the review PDF, checks the evidence and confirms the management declaration. Return a stale or incomplete submission with a reason.
6. Download the original issued PDF. Scan its QR code and select the file to check the detached signature and current status. Preserve the unmodified original. Redaction or reprinting changes the file. A corrected issue supersedes the previous version. Administrators can revoke an issued report with a reason. Superseded and revoked versions remain identifiable.

Reports include reviewer email addresses, activity notes and filenames. Review these before sharing. Private audit ZIPs also include the underlying files. Use approved secure channels for delivery and scan untrusted attachments before opening. The upload gate checks file size and type signatures. It does not scan for malware.

## Evidence, coverage and disclosures

Primary and estimated shares count activities. Proxy share uses reported emissions. The proxy flag identifies bundled UK factors and source references labelled as proxies. Complete scheduled coverage cannot detect an omitted facility or verify the truth of a document. The current inventory includes unrejected entries, including drafts. Management approval applies to one frozen inventory. Live activities remain editable under normal workspace permissions.

The detailed report includes a location-based gross inventory. Its India grid series covers CO₂ only. In **Setup**, enter the market-based total or use the electricity calculator. It applies separate factors to contractually matched and unmatched kWh, and copies the total and documented basis into the draft. Recalculate after changes to the inventory or factors. Confirm Scope 2 contractual eligibility, inclusions, gases, current factors, geographic relevance and materiality before external disclosure. Baselines come from the selected earlier year's available records at submission. Confirm comparability and recalculation policy. Reduction scenarios do not measure realized savings.

**Disclosures** exports selected BRSR Principle 6 emissions indicators, including inputs for BRSR Core intensity measures, and selected GRI 305 metrics. Enter annual energy, water and waste totals with their sources in **Setup** to include selected BRSR Principle 6 E1, E3, E4 and E9 figures and intensities in exports and the detailed report. The calculation uses entered PPP-adjusted turnover and physical output. Check the applicable reporting methodology and use the correct denominators. Missing denominators are left blank. A missing scope may contribute zero to the gross sum. Check the boundary and screening before using those figures. Validate year-specific regulatory requirements, FX, PPP, units, restatements and other disclosures separately. The crosswalk is preparation support. ZeroGraph does not submit filings or certify compliance with any framework.

### BRSR filing check

Under **Reports → Disclosures**, upload a standalone XBRL instance of up to 4 MiB. The browser reads numeric facts for the selected April–March year in contexts without dimensions. Select the filing entity and context, then choose a ZeroGraph disclosure and an XBRL fact. Confirm the entity, boundary, indicator and units before comparing. Repeated facts within the same concept, context and unit require review in the filing tool.

The check reports exact matches, differences within declared rounding and mismatches. Download the review as CSV before leaving the page. The current draft supplies the comparison figures. Confirm your filing taxonomy with the exchange and run its validator before submission. Water discharge is grouped by destination and waste disposal by method. Retain the separate treatment-level and waste-category schedules for the exchange template.

## Partners

An administrator creates one request per supplier activity or review in **Partners**. Share [the inbox link](https://zerograph.in/exchange) privately with the named recipient. No invitation email is sent automatically. The recipient uses the same verified email and must be outside the organization. Access lasts 30 days or until withdrawal. Changing the current issued version also ends review access. Copies already downloaded remain with the recipient.

For multiple suppliers, download the **Bulk supplier requests** CSV template in Partners. Fill the email, firm and topic columns, upload up to 50 rows for the selected year and confirm the preview. The batch is atomic and skips matching active requests. Share inbox access with recipients after it succeeds.

Suppliers submit a dated quantity, unit, rate, factor source and year, category, facility, notes and supporting document. The customer reviews these and accepts or declines. Acceptance creates a single draft with primary supplier evidence. Check for overlap before accepting.

External reviewers see the specified issued version and its linked evidence. They can return findings or a separate PDF statement identifying the report ID, version, criteria, exclusions, level and opinion. A customer invitation does not make someone an accredited provider.

### Verification partner onboarding

The [partnership enquiry](https://zerograph.in/contact?plan=Verification) opens the applicant's email client. It does not appoint a provider. Before enabling any provider, the operator should independently verify the legal entity and named signatory, accreditation directory entry and scope, validity, GHG competence, independence and conflicts, and execute engagement and data handling terms. Check ISO 14065 and ISO/IEC 17029 accreditation where applicable. Define applicable ISO 14064-3 or other engagement criteria, materiality and assurance level with the customer. Retain the source checks and next renewal date.

Only the service operator can maintain the private zg_private.verifiers table. Record the lowercase signatory email, body, accreditation reference, scope and expiry. Enable only after those checks. Keep the list empty until appointment. Disable immediately on suspension or loss of authority. The registry only indicates a separate unmodified statement when a recognized provider responded within its validity for a current report, the accreditation reference matches and access has not been withdrawn. Obtain the statement and validate the precise scope and signature before repeating any claim. The registry cannot determine sector eligibility or assess fieldwork.

## Integration and verification

Use the disclosure CSV for spreadsheet import. Use the UTF-8 JSON export for original text and exact quantities. The schema identifier is zerograph.inventory.v1. The pack contains organization name, starting FY, profile, baseline tonnes by scope and rows. Each row includes activity ID, dates, facility, quantity, factor (kg per unit), kg result and proof metadata. Use the frozen JSON from Approval for reproducible integrations. The private audit ZIP adds the original PDF, current registry record, evidence manifest, disclosure CSV and linked originals. It checks each stored fingerprint and stops above 64 MiB of binary files.

A signed-in integration can also use Supabase RPC report_workspace under the user's active, verified session. Send task load with args containing org UUID and integer year, then task view with those arguments plus the version id. Use task pdf to retrieve the authorized original. Match its SHA-256 to verify_inventory with the report_id UUID and check the current status. Never place service keys in a client or give an integration a user's password. Bind imports to the organization, version ID and PDF fingerprint. Keep the source status and retrieval time with each downstream record.

The PDF has a detached P-256 ECDSA signature over its bytes with SHA-256. The per-version public key and raw signature are hex-encoded in the registry. Trust is anchored in the live ZeroGraph registry over HTTPS. The signature does not represent a government-issued DSC, personal digital certificate or independent carbon verification. The inventory digest is computed over the database snapshot's PostgreSQL JSONB text serialization, which differs from a formatted JSON download.

## Operations

The reporting migration follows the workspace-access migration. Apply `20261231180000_bulk_supplier_requests.sql` before deploying the client with bulk uploads. Deploy the updated `issue-inventory` function to include resource metrics in issued PDFs. Apply it in a transaction and deploy issue-inventory using the project function configuration. The authenticated preparation RPC verifies the session and segregates approval. Only the issuer can register a signed original. The signing service caps each version at 1,500 activities, 2.2 million serialized input characters and a 4 MiB PDF. Plan larger engagements separately. Keep backups of the private tables and verify retention, recovery and regulatory requirements with each customer.

For local release tests, run npm test, npm run typecheck, npm run lint and npm run build. With the production build on port 4173 run python client/tests/reports.py 4173. With Docker Compose, Playwright, Chromium, Deno 2 and Python cryptography installed, run DENO_BIN="$(command -v deno)" bash client/tests/security/run.sh. This uses a disposable stack with synthetic accounts. No production reports are created.
