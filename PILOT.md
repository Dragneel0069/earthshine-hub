# ZeroGraph pilot plan

## First customer

Start with an Indian manufacturer or service business that has one to three sites and a customer asking for annual emissions figures. The likely operator is the finance, facilities or sustainability lead with access to electricity bills and fuel records. Ask for a redacted example of the customer questionnaire first.

**Offer** a guided pilot that turns one financial year of activity into a traceable emissions summary. Deliver the PDF, the activity ledger, a missing-data list and a short review of the largest sources. Agree on the facilities and categories in writing before quoting.

## Five-minute demonstration

1. Open `/` and select **Explore live demo**. Identify the data as fictional.
2. Filter to Scope 2 and open an electricity bill. Show the recorded quantity and CEA factor.
3. Create a blank browser workspace. Record 1,000 kWh for FY 2025–26 and reconcile the 675 kg result with a calculator.
4. Show the coverage gap in Reports. Download the CSV and PDF. Explain how a reviewer traces a record back to the customer's bill.
5. Return to the demo. Model a 10% reduction in electricity use. Ask which facility the prospect wants to review first.

## Thirty-day commercial experiment

| Week | Work | Evidence to collect |
| --- | --- | --- |
| 1 | Interview five prospects with a real supplier request. Ask how they assembled the last response and who signed it. | Required fields, deadlines, time spent and the budget owner |
| 2 | Run two guided imports using redacted records. Watch where users hesitate. | Time to first correct entry, rejected rows and missing factor requests |
| 3 | Reconcile results with the facility lead. Offer a paid, fixed-scope pilot covering one site and a review call. | Agreed scope, review effort, willingness to pay and unresolved differences |
| 4 | Have a second operator repeat the import and reproduce the report independently. | Repeat usage, support time and whether a prospect approves a paid continuation |

Treat these counts as proposed experiment targets. Set pricing after measuring onboarding and review time. A reasonable structure to test is a one-time setup fee plus an annual fee per facility. Quote supplier-specific research and independent assurance separately.

## Before inviting live customer data

| Owner | Release check |
| --- | --- |
| Product | Confirm the contact mailbox and email client handoff. Business subscriptions use Razorpay when a live account is linked. Enterprise enquiries and the billing fallback open email drafts. Verify the account provider and recovery links, remove or gate unreviewed legacy routes, and review the Terms and Privacy wording. |
| Engineering | Use a dedicated staging Supabase project. Test confirmed signup, organization creation, role change, editor and viewer access, logout and password recovery. Verify database policies block cross-organization reads and writes, including changing a draft's organization. Enforce permitted statuses and recompute or validate totals at the database boundary. |
| Sustainability lead | Agree consolidation boundaries and fiscal dates. Reconcile every pilot total to bills. Check UK proxies against Indian or supplier-specific data. Review refrigerant GWP basis, location versus market-based electricity, relevant Scope 3 categories and double counting. |
| Security and operations | Verify backups and restoration on staging, role revocation, audit history, access logging, retention periods, incident contacts, HTTPS, origin controls and a rollback build. Avoid shared browser profiles for company data. |

## Release decision

A useful first pilot succeeds when the operator can reproduce every reported figure, identify gaps and generate a second report without engineering help. Keep the working-estimate label until a qualified reviewer has signed off the boundary, factor choices and required disclosures. Publish customer numbers, testimonials or savings only with evidence and permission.
