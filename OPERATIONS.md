# Running ZeroGraph

## Owner access and daily checks

JK Singh can sign in through Google with zerograph.in@gmail.com and open [Business operations](https://zerograph.in/owner). The server checks the current OAuth session and verified Google identity before binding the designated owner ID. A public contact change alone cannot confer owner access. An organization administrator has separate permissions. If an owner changes, use an independently approved database migration and keep an audit record of the handover.

- Check **Inbox** daily. Public enquiries contain unverified contact details. Check the sender and destination before sending a reply from the business mailbox. For a signed-in request, use **In-app reply** and save. The customer can read it in Help & support. Record the actual outcome before marking a lead won.
- Review **Billing** for failed renewals, cancellations, recently checked subscriptions and refunds. Compare receipts to Razorpay settlements. Monthly recurring revenue counts monthly mandates at ₹2,999 and continuing annual mandates at ₹29,990 divided by 12. Cancellations retain access to the paid period. Aggregate page views include repeats. Conversion is won public enquiries divided by all public enquiries.
- Review **Activity** for account and role changes. For suspected unauthorized activity, restrict access, preserve affected logs, confirm scope and follow applicable incident response obligations.
- Register independent reviewers only with current directory evidence, relevant scope, signed authority and independence clearance for the engagement. Suspend expired or withdrawn authorizations. A ZeroGraph report signature identifies the document. The independent opinion comes from the selected verifier.
- Keep source references and review dates in **Reviews**. Keep signed contracts, private credentials, personal records and customer bills out of free-text notes.

## Payments and taxes

1. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Supabase Edge Function secrets for the activated merchant with Subscriptions enabled. Keep checkout disabled until the availability response reports version 2 and ready true. Confirm that the displayed merchant name matches the contracted seller.
2. Check monthly and annual checkout for one administrator and check viewer denial. With separate permission for a real payment, confirm the amount, payment ID, provider subscription, captured status and billing period. Refresh Business billing after checkout. A redirect alone cannot grant access. Check Settings for received payments. Capture an actual renewal and verify cancellation at period end before general rollout.
3. Subscription state is refreshed by Business billing, and by an administrator opening the workspace when a renewal check is due. Reconcile provider payments and refunds directly in the merchant dashboard, including closed subscriptions. Missing or mismatched provider invoice references require reconciliation. No refund is initiated by this application.
4. Before issuing tax invoices, obtain the verified legal seller name, address, state, GST registration status and GSTIN where applicable. Agree on tax-inclusive or exclusive pricing, classification, invoice numbering, supply location, buyer details, applicable tax rates, credit notes and applicable electronic invoicing rules with an Indian tax professional. Issue through the approved accounting system and match to the payment record. A payment acknowledgement alone does not meet GST invoicing requirements.
5. Keep the confirmed Gmail address until the domain mailbox can send and receive. Configure SPF, DKIM and DMARC with the chosen provider. Test replies and bounces from a separate account before replacing the contact address.

## Recovery and scheduling

The daily job runs at 01:15 UTC, 06:45 India time. It saves one copy per organization and financial year with eligible activities. It prepares the previous month's reporting-year snapshot for opted-in teams and schedules the in-app reminder. Administrators can save a manual copy once per day. Daily and manual copies are kept for about 30 days and monthly copies for about 400 days.

For recovery, download **Archive JSON** and **Recovery JSON** from Settings. Keep the original archive encrypted. In a separate browser profile choose **Restore backup** and compare the restored draft counts, financial years, factors, facilities, quantities and totals with the source. Record discrepancies before any re-entry. The copy cannot restore user roles, approvals, uploaded evidence, a signed report or the entire database.

Monitor the latest execution of *zerograph-daily* in the host's scheduler and confirm an expected daily copy appears. For host failure protection enable independent managed database backups, export evidence storage to an access-controlled second location, define deletion periods with the operator and rehearse recovery to an isolated project. Record the restore time, missing data and approval. Same-database copies cannot provide recovery from loss of the database.

### Restore rehearsal

Run `bash client/tests/security/run.sh` from the checkout with Docker Compose, Node, Python, Playwright and Chromium. The suite attaches synthetic evidence to an activity and creates daily archives. It streams a PostgreSQL dump into a new network-isolated container, compares the contents of eight tables, checks the document hash and activity link, and verifies that browser roles cannot read the document table directly. Both databases are disposable. This measures local recovery with synthetic data.

For a managed recovery exercise, record the timestamp and source of the independent backup. Restore into an isolated project with outbound mail, payments, scheduled jobs and public access disabled. Keep the original intact. Uploaded inventory evidence and issued PDFs live in `zg_private.documents`. Include private schemas, authentication records, grants and policies in the restore plan. Restore any external object backups separately. Compare user and membership counts, per-organization activity totals, archives, ledger entries, file fingerprints and report links against the source manifest. Test allowed and denied access using dedicated test identities. Record elapsed time, newest recovered record, discrepancies and operator sign-off before retiring the isolated copy.

## Release checks

Release the repository root from main through the Vercel project zerograph-rebuild. The build runs unit tests, then checks the compiled site, redirects, security headers, assets, API validation and protected endpoints. Confirm the preview commit before deploying that same commit to production. From the repository root, run TEST_ORIGIN=https://zerograph.in node test-migration.mjs and TEST_ORIGIN=https://zerograph.in node test-api.mjs after release. Verify billing availability separately. If checks fail, roll back to the last verified Vercel deployment and repeat the checks.

Before testing account isolation on a hosted project, verify that its backend identifier and data are separate from production. Use two synthetic organizations. Check that one cannot read or change the other's activity and evidence, then downgrade and revoke an editor and recheck access in an open session. A hostname redirecting to the live app is unsuitable for this test.

Review production warnings for missing framing protection, content security policy and disabled checkout. A passing public page check alone cannot establish payment readiness. The current connector requires a live Razorpay key. If a release fails, pause onboarding, restore the last verified frontend release through the hosting provider and repeat the public checks. Preserve database grants and audit history. Reconcile in-flight payments against provider records before reopening checkout.

## Annual factor and methodology review

Check official releases each April and when new CEA or DESNZ editions appear. Preserve the previous source, edition, year, table or row, geographic applicability, greenhouse gases and units with each calculation. Record the new edition and reviewer in the private review register.

- Use the CEA v22 [guide](https://cea.nic.in/api/cdm-report-version/view-pdf/en/82), Annexure I for location-based grid electricity. FY 2025–26 is 0.675 kg CO₂ per kWh. Label subsequent years as proxies pending new data.
- For stationary power generation, use Appendix B's final fuel emission factors after oxidation with gross heat input in GJ. One gram per MJ equals one kg per GJ. Ten GJ of Indian coal yields 906 kg CO₂. Exclude duplicate entries by litres. Check boundaries and other gases separately.
- Review the [UK DESNZ flat file](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025) against recorded row IDs. Treat UK defaults as proxies in India. Document local alternatives, units and conversion rationale.
- Reproduce a complete reporting year from source records, including a missing month, actual zero and cross-year boundary. Reconcile CSV, PDF, facility totals, comparative coverage and locked versions. Get another reviewer to check the calculations before changing defaults. Keep an approved release record and retain old factor snapshots.
- For outside review, provide the methodology, reporting criteria, boundary, supplier coverage, exclusions, factor catalogue, uncertainty notes, example inputs, calculation export and version history. Ask the reviewer to document scope, conflicts, tests, findings, limitations and permitted public wording.

## Five pilot workspaces

Start with two single-office pilots, two factories and one multi-site group. These are recruitment targets. For each, agree on one reporting period and the responsible customer reviewer. Obtain permission before taking bills or contacting third parties. Set a deadline and define fees, storage, support and deletion in writing. Use in-product access controls for records.

**Invitation draft**

Would your team like to reconcile one month of electricity and fuel records? ZeroGraph can help organize activity data and prepare a draft carbon inventory for your reviewer. We would agree on the facilities, timeline and any cost before receiving documents. If useful, please reply with the site count and reporting deadline. Please leave bills out of the email.

**Interview record**

Record the reporting objective, reporting period, facilities, existing process, original preparation time, time spent in the pilot, expected versus supplied documents, missing periods, corrections, unresolved differences and the customer's assessment. Use the same scope and time definition for any comparison. Keep source evidence and ask permission separately for each intended use.

**Publication consent draft**

I am authorized to approve the attached wording and figures on behalf of [organization]. I approve [exact quote, metrics, dates, name and logo if applicable] for [channels] until [date]. I understand the reporting boundary, exclusions and assurance status. Corrections or withdrawal can be requested at [contact]. Name, position, signature and date [complete before use].

Record the signed document reference and next review date. No quote, logo, customer name, impact claim or verification endorsement is approved by creating a review entry.
