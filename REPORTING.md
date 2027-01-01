# Issuing a ZeroGraph inventory

Use [the public sample](https://zerograph.in/demo) to demonstrate an inventory. It contains synthetic activities. A buyer can use [the document registry](https://zerograph.in/verify) to check a real issued PDF without sending the file to the platform.

## From inventory to signed PDF

1. Sign in to the organization. The administrator should invite a second person as an editor in Settings. The editor prepares and submits the inventory. Only a different administrator can issue it. A single user can always export a draft.
2. In **Reports → Setup**, confirm the legal entity, reporting boundary, emissions sources and sites. Add expected sources that have no activity. A scheduled month counts once for a facility, source label and scope. Entering one utility invoice cannot cover another facility. Explain partial reporting years and irregular schedules. Save the schedule before submission.
3. In the ISO 14064-1:2018 section, record the reporting purpose, intended users and criteria for significant indirect emissions. Document the consolidation method, exclusions, uncertainties, gases, global warming potentials, comparison policy and reduction actions. For market-based electricity, retain the supporting contracts and explain the alternative total. Enter applicable turnover, PPP-adjusted revenue, output and staff figures. Screen all 15 Scope 3 categories.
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

In **Reports → Partners**, the follow-up list includes unanswered supplier requests after seven days or within three days of expiry. Open an individual email draft from the list or download upcoming calendar reminders. The calendar contains generic events and a link to Reports. Check the current request status before sending a draft, since a supplier may have replied since the calendar was exported. Administrators also see a count of due follow-ups in the report overview.

Suppliers submit a dated quantity, unit, rate, factor source and year, category, facility, notes and supporting document. The customer reviews these and accepts or declines. Acceptance creates a single draft with primary supplier evidence. Check for overlap before accepting.

External reviewers see the specified issued version and its linked evidence. They can return findings or a separate PDF statement identifying the report ID, version, criteria, exclusions, level and opinion. A customer invitation does not make someone an accredited provider.

### Verification partner onboarding

The [partnership enquiry](https://zerograph.in/contact?plan=Verification) opens the applicant's email client. It does not appoint a provider. Before enabling any provider, the operator should independently verify the legal entity and named signatory, accreditation directory entry and scope, validity, GHG competence, independence and conflicts, and execute engagement and data handling terms. Check ISO 14065 and ISO/IEC 17029 accreditation where applicable. Define applicable ISO 14064-3 or other engagement criteria, materiality and assurance level with the customer. Retain the source checks and next renewal date.

Only the service operator can maintain the private zg_private.verifiers table. Record the lowercase signatory email, body, accreditation reference, scope and expiry. Enable only after those checks. Keep the list empty until appointment. Disable immediately on suspension or loss of authority. The registry only indicates a separate unmodified statement when a recognized provider responded within its validity for a current report, the accreditation reference matches and access has not been withdrawn. Obtain the statement and validate the precise scope and signature before repeating any claim. The registry cannot determine sector eligibility or assess fieldwork.

## Product, electricity and enterprise workpapers

Open **Reports → Products** to calculate cradle-to-gate footprints per output unit. Enter physical activity, emission factor, evidence source and allocation for each input. Keep the complete boundary and any exclusions in the workpaper. The CBAM shipment worksheet uses entered operator or default embedded intensities and the net shipment mass. Confirm the goods classification and applicable treatment of indirect emissions with the importer. Use the current European Commission template and its verification process for formal reporting.

Under **Reports → Setup**, reconcile eligible renewable energy certificates and power purchase agreements against purchased electricity by site. Record vintage, eligible quantity, evidence and factors, and check overlapping claims. Review the remaining factor and its source. Apply the result and save the reporting setup separately. Export the complete instrument register alongside inventory evidence.

The **Disclosures** tab contains selected additional BRSR Core indicators and a CSV export of current and prior year values. The **Assessments** tab contains a climate risk register and distinct impact and financial materiality scores for review. **Reduction plan** tracks project owners, planned and measured reductions, simple payback and first-year ROI. Roadmap figures assume a flat baseline and avoid extrapolating projections when reported reductions exceed it. Check for overlapping projects.

Under **Reports → Partners**, score a supplier request on inventory coverage, evidence quality, targets and progress. Assess all four criteria and provide an assessor and rationale before exporting a complete score.

These drafts are stored in the current browser, scoped to the account, workspace and financial year. Export copies for retention. Inventory readiness flags atypical monthly quantities where enough comparable months exist. Factor suggestions use the bundled library, activity text and the selected unit. Review source evidence and factor suitability before accepting a result.

In an organization workspace, **Group inventory** combines current issued reports for the same year from organizations you have permission to report on. Find the current issued report for each selected entity or enter its ID. Choose the consolidation method, document the group boundary and supply evidence for intercompany eliminations. Each source retains its issued report ID and snapshot digest in the CSV. The group total is blank when any source lacks a scope. Review reported balances, boundaries and overlapping operations before disclosure.

Use **Reduction plan** to draft absolute targets and compare emissions intensity. Enter the applicable SBTi standard version, pathway, covered baseline tonnes and reduction percentage. The annual path uses linear interpolation and can compare later recorded totals for full-scope targets. Confirm that inventory boundaries and factor bases match before using a variance. The benchmark requires a documented reference with the same scope, year, boundary and output unit. Both worksheets export CSV and retain draft settings in the browser.

## Recurring CSV imports

In **Import data**, choose the accounting or utility source type and upload its CSV export. Map stable bill and line references, dates, physical quantities and units. Choose one activity factor for the batch and provide a facility column or fixed facility. Accounting amounts can remain in the file. Select the quantity column in the factor's physical unit. Use a finished billing period within one financial year.

Save the mapping to reuse it on the same browser and workspace. Keep the source name and source IDs consistent when new bills arrive. A repeat upload skips an unchanged activity and stops for a conflicting or rejected reference. Correct conflicting data through the existing activity workflow before importing again. Import creates drafts. Retain the original source records and attach evidence in Reports as needed.

## Integration and verification

Use the disclosure CSV for spreadsheet import. Use the UTF-8 JSON export for original text and exact quantities. The schema identifier is zerograph.inventory.v1. The pack contains organization name, starting FY, profile, baseline tonnes by scope and rows. Each row includes activity ID, dates, facility, quantity, factor (kg per unit), kg result and proof metadata. Use the frozen JSON from Approval for reproducible integrations. The private audit ZIP adds the original PDF, current registry record, evidence manifest, disclosure CSV and linked originals. It checks each stored fingerprint and stops above 64 MiB of binary files.

A signed-in integration can also use Supabase RPC report_workspace under the user's active, verified session. Send task load with args containing org UUID and integer year, then task view with those arguments plus the version id. Use task pdf to retrieve the authorized original. Match its SHA-256 to verify_inventory with the report_id UUID and check the current status. Never place service keys in a client or give an integration a user's password. Bind imports to the organization, version ID and PDF fingerprint. Keep the source status and retrieval time with each downstream record.

The PDF has a detached P-256 ECDSA signature over its bytes with SHA-256. The per-version public key and raw signature are hex-encoded in the registry. Trust is anchored in the live ZeroGraph registry over HTTPS. The signature does not represent a government-issued DSC, personal digital certificate or independent carbon verification. The inventory digest is computed over the database snapshot's PostgreSQL JSONB text serialization, which differs from a formatted JSON download.

## Operations

The reporting migration follows the workspace-access migration. Apply `20261231180000_bulk_supplier_requests.sql` before deploying the client with bulk uploads. Deploy the updated `issue-inventory` function to include resource metrics in issued PDFs. Apply it in a transaction and deploy issue-inventory using the project function configuration. The authenticated preparation RPC verifies the session and segregates approval. Only the issuer can register a signed original. The signing service caps each version at 1,500 activities, 2.2 million serialized input characters and a 4 MiB PDF. Plan larger engagements separately. Keep backups of the private tables and verify retention, recovery and regulatory requirements with each customer.

Apply `20270101090000_subscription_and_single_estimate.sql` before activating the new website, and deploy the updated inventory issuer alongside it. Confirm that active paying organizations retain access. Email verification returns to the existing `/dashboard` callback. Organizations without a current paid term lose company workspace access until activation. Existing inventory records are retained. Access is granted by an active paid provider period or by a confirmed manual payment recorded in `zg_private.subscription_access`. For manual activation, an authorized database operator records the organization UUID, paid-through timestamp and invoice reference after confirming payment. Renew by updating those details. Keep payment instrument details out of the reference. Online checkout remains paused.

For local release tests, run npm test, npm run typecheck, npm run lint and npm run build. With the production build on port 4173, run the landing, billing and organization browser tests. With Docker Compose, Playwright, Chromium, Deno 2 and Python cryptography installed, run DENO_BIN="$(command -v deno)" bash client/tests/security/run.sh. This uses a disposable stack with synthetic accounts. No production reports are created.

## Activity feed API

Send JSON to `POST /api/v1/activity-import` with a verified ZeroGraph session bearer token. The account must be able to view and edit emissions for the subscribed organization. Connectors can submit normalized physical quantities as inventory drafts.

```json
{
  "organizationId": "10000000-0000-4000-8000-000000000001",
  "feed": "pune-utility",
  "factor": "grid",
  "year": 2025,
  "records": [
    {
      "reference": "bill-102",
      "start": "2025-04-01",
      "end": "2025-04-30",
      "quantity": "1000.5",
      "unit": "kWh",
      "facility": "Pune"
    }
  ]
}
```

Use the same feed and reference on retries. For multi-line bills include a stable `line` on every record in the batch. A batch accepts up to 100 records and 128 KiB. Dates use YYYY-MM-DD and completed periods within one Indian financial year. Use the exact unit for the selected factor. The server uses its factor library and returns counts for imported and unchanged records. A source conflict requires reviewing the existing entry. A retry response means a concurrent import changed the set of rows and the same batch should be resubmitted. Review the resulting drafts and attach source evidence in Reports.

## Climate disclosure preparation

In **Reports → Disclosures**, select **IFRS S2** or **ESRS E1** to prepare selected greenhouse gas figures and add governance, strategy, risk and target narratives. ESRS E1 includes separate location-based and market-based totals where the draft contains the required figures. Missing or invalid scope figures and an undocumented market-based amount stay blank. Save narrative drafts in the current browser and export the CSV for review against the applicable reporting requirements.

## International and specialist preparation

In **Reports → Disclosures**, open the international preparation registers for CSRD, ESRS, CDP, IFRS S1, GRI, TCFD, SASB, EUDR, GRESB and BRSR. Record the applicable framework version and evidence for the organization and year. The registers track per-entry review and export CSV. Review status records a workpaper decision. It does not represent a submission or assurance opinion.

In the BRSR filing check, confirm each annual numeric fact mapping before comparing values. Download an updated XBRL draft to replace the mapped numeric values in your uploaded instance. The export retains the taxonomy reference, reporting contexts, units and declared precision. Validate against the applicable filing rules and review the updated instance before submission.

In **Reports → Specialist tools**, workpapers cover multi-impact lifecycle inventory, nested manufacturing BOM rollups, eco-design comparisons, financed emissions attribution, climate credit-loss scenarios, sustainable lending KPIs, and CBAM certificate budget scenarios. Use the same declared basis for comparisons. These tools depend on documented inputs. They do not choose licensed factors, PCAF asset-class methodologies, future carbon prices, or credit shocks. Export structured working data from the Digital Product Passport register. Use the evidence registers for Digital Product Passports, EPD preparation, environmental observations, EHS actions, employee campaigns and CBAM shipment evidence. Passport publication, EPD verification, satellite imagery retrieval and employee participation management require separate services.

### Shared workpaper drafts

After applying `20270101153000_shared_report_workpapers.sql`, users with reporting access can load workspace copies of the new registers and specialist calculators. An editor can save after loading the current revision. Concurrent edits require reloading before saving. Loading a draft populates the form, and the browser copy remains a separate save. Only share evidence references and data approved for your organization.

## Interval meter API

Send JSON to `POST /api/v1/meter-readings` with a verified ZeroGraph session and access to edit the subscribed organization. An example request is:

```json
{
  "organizationId": "10000000-0000-4000-8000-000000000001",
  "readings": [
    {
      "meterId": "meter-pune-1",
      "facility": "Pune",
      "startUtc": "2025-04-01T06:00:00Z",
      "kWh": 3.2
    }
  ]
}
```

Provide interval consumption, using completed 15-minute UTC intervals. The timestamp and meter ID determine the draft reference. Keep meter IDs unique across gateways within the organization. The server uses the Indian financial year and grid factor. Retry the same request for unchanged readings. Correct conflicting readings in the activity workspace. Connect a meter gateway to send batches, and retain its calibration and completeness records.

## Source connections

Use **Reports → Specialist tools → Sentinel-2 scene catalogue** to find acquisitions for a site and date range. Search requests send the coordinates to Earth Search after the user clicks Search. The results link to public metadata and show scene-wide cloud cover if supplied. Record your interpretation and evidence in the environmental observation register.

Use **Import data → Recurring accounting and utility imports → Accounting** to preview a bill from the configured Zoho Books India organization. Map its physical quantities to an activity factor and confirm the facility, reference and unit before importing. The duplicate checks use the bill and line IDs.

For this workspace-specific connection, configure server-side `ZOHO_BOOKS_WORKSPACE_ID`, `ZOHO_BOOKS_ORGANIZATION_ID`, `ZOHO_BOOKS_CLIENT_ID`, `ZOHO_BOOKS_CLIENT_SECRET`, and `ZOHO_BOOKS_REFRESH_TOKEN`. The OAuth authorization needs the `ZohoBooks.bills.READ` scope in the India data centre. This configuration binds one Zoho organization to one ZeroGraph workspace. Store credentials in Vercel environment settings. The integration reads an explicitly selected bill.
