# ZeroGraph

ZeroGraph turns activity data into a working greenhouse gas inventory for Indian financial years. The public home page at `/` includes a live dashboard preview, an electricity estimate and a downloadable sample report. Use `/demo` for the fictional inventory, `/calculator` for a free calculation and `/dashboard` for the selected customer workspace. The legacy `/platform` link still works. See [PILOT.md](PILOT.md) for the launch checklist.

## Open the single-file edition

Open `ZeroGraph.html` in a current desktop browser with JavaScript enabled. No server or account is needed. Its installed copy is a self-contained demo and calculator. Keep the file at a stable location. Storage for local files varies by browser and can disappear if the file moves. Save a JSON backup before closing or moving the file. For a stable origin, use the local server below.

To rebuild the standalone file after installing dependencies, run `npm run portable`. The file is created under `portable/`. Its routes use URL fragments and its security policy disables network connections. Run `python tests/workflow.py portable/ZeroGraph.html` with Playwright to exercise it in offline mode.

## Run locally

Use Node 24 and npm 11. Use `package-lock.json` for npm. Keep the hosted Bun lockfile in sync when dependencies change. If you have the prebuilt local edition, run `node serve.mjs` in the extracted folder and open `http://127.0.0.1:4317` on that computer.

```sh
npm ci
npm run dev
```

The development server uses port 5173. For the production build, run the following.

```sh
npm run typecheck
npm test
npm run lint
npm run build
npm run preview -- --port 4173 --strictPort
```

Serve `dist/` over HTTPS, with missing navigation paths rewritten to `index.html`. Keep existing static files accessible. Leave the service worker and HTML revalidatable on deploy. Preview is for testing. No migration runs as part of a build.

## Workspaces

- **Demo** has two years of synthetic records. It identifies itself in the workspace selector and both exports. Reset it under Settings.
- **Browser** workspaces start empty. They use local storage in the current browser profile. Anyone using the profile can access them. They remain after account logout and disappear when site data is cleared. Use Settings to save a JSON backup, then restore it into a separate browser workspace. Backup and export files are unencrypted.
- **Account** workspaces use the existing Supabase Auth and organization schema. Membership selection, permissions and activity queries are organization-specific. A new account with no membership can create an organization using the existing membership trigger. Browser data is never uploaded automatically.

The source distribution omits environment files. The original Git checkout contains client configuration, so use a staging override before any real account testing. With no configuration, the browser edition still works. For a staging project, copy `.env.example` to `.env.local` and fill in your own public client settings. Never put a service role secret or a private key in a Vite variable. Rebuild after changing settings.

## Customer accounts and team access

Sign in using Google or a password followed by the emailed sign-in link. Open the latest email in the same browser and device. Authorization uses Supabase Auth session records, including the authentication method. A password alone cannot open an organization, even if the provider auto-confirms new email addresses. Recovery requires a recovery link and signs out existing sessions after a password change.

1. Create an organization while signed in, or expand **Join with an invitation code**.
2. As an administrator, open **Settings → Team access**, enter a teammate's email, choose a role and create the invitation.
3. Share the code privately with the named colleague. ZeroGraph does not send this invitation automatically. The code works once, expires after 48 hours and is replaced by a new code for that address. The teammate can enter it during onboarding or in Settings after verifying the matching email.
4. Use Settings to cancel an invitation, change a role or revoke a membership. The database applies changes to new requests immediately. An open foreground tab normally refreshes membership within 20 seconds. Offline cloud access is blocked. Any files already exported or data already seen by a member remain outside this control.

| Role | Read inventory and report summaries | Edit drafts | Use PDF and CSV exports | Manage membership |
| --- | --- | --- | --- | --- |
| Viewer | Yes | No | No | No |
| Editor | Yes | Yes | Yes | No |
| Administrator | Yes | Yes | Yes | Yes |

Viewers can inspect the rows that make up a summary. Export controls cannot prevent copying readable data. New members can be editors or viewers. Only the organization creator receives administrator access. The database preserves organization and author identity, recomputes totals from quantities and rates, records changes in the ledger, and limits application writes to drafts. Emission factors and underlying activity evidence still need review.

## Reporting and external review

See [REPORTING.md](REPORTING.md) for the evidence workflow, approval, signing, supplier requests, auditor packages, disclosure scope, verifier onboarding and integration contract. The sample is at /#report, the public registry is at /verify, and invited recipients use /exchange.

## Business subscriptions

The Business card opens `/billing`. An organization administrator can also open it from Settings. The browser never sets a price or confirms payment. The `business-billing` Edge Function verifies the current Auth session and admin role, then uses the Lovable Razorpay connector for checkout and fresh subscription reads. Razorpay manages the monthly mandate. Each authorization covers up to 12 monthly payments of ₹2,999 for one organization. A new authorization is needed after those payments. Cancellation is scheduled for the end of the current billing period.

For an existing deployment with workspace access installed, apply [the billing migration](supabase/migrations/20261219160000_business_billing.sql) in a transaction and deploy `supabase/functions/business-billing` with its configuration from `supabase/config.toml`. The public availability action only reports readiness. All subscription actions authenticate internally. The service-only table records provider references and reservations. It stores no payment credentials.

Use [Lovable Connectors](https://lovable.dev/dashboard?connectors) to add a Razorpay app connection for the live, activated merchant account with Subscriptions enabled. Link it to the project. Keep credentials in the secure connector form. The function expects the connector-managed server variables `LOVABLE_API_KEY`, `RAZORPAY_CONNECTION_KEY` and `RAZORPAY_CONNECTION_KEY_ID`. Test and missing connections keep checkout disabled. Check `/billing` for the sign-in prompt once connected. The first admin checkout reuses or creates the matching monthly plan and generates a Razorpay-hosted authorization link valid for 24 hours. Reopening the link does not create another mandate.

The billing page fetches the provider state on open, on return from checkout and on manual refresh. Paid status requires a matching plan, subscription, positive payment count and a current paid period. Existing workspace access remains governed by organization membership. No existing customer is locked out by this release.

## Deployment and verification

For an existing organization-schema deployment, apply [the workspace migration](supabase/migrations/20261219124900_workspace_access.sql) in one transaction before publishing this frontend. It adds private invitations, scoped RPCs and session checks. Check that the Auth redirect allowlist includes the production root, `/dashboard` and `/reset-password`. Verify the email sender and Google OAuth separately. Historical setup migrations include destructive resets. Never replay them on a populated project. If the web release must be reverted, keep the stricter grants in place and pause account onboarding until frontend and database are compatible again.

Run `bash tests/security/run.sh` from the checkout after `npm ci`. The suite requires Docker Compose, Python Playwright, Chromium and curl. It boots fresh PostgreSQL, GoTrue, Mailpit and PostgREST containers, supplies local-only configuration to a production build, and destroys its own containers on exit. It tests account creation, email-link login and recovery, authorization, profile protection, team changes, isolation, deletion history, offline behavior and revocation. Only local fixture mail is sent. Live mail delivery, real Google consent and infrastructure recovery are separate operational checks.

## Walk through the product

1. Choose **Create workspace** in the sidebar. Select FY 2025–26.
2. In **Calculator**, choose Grid electricity. Record 1,000 kWh on 1 April 2025. The result is 675 kg, or 0.675 tonnes, of CO₂.
3. Add 100 L of mineral diesel on the same day. This adds 266.155 kg CO₂e to Scope 1. The total becomes 0.941155 tCO₂e.
4. Review quantities, sources and units in **Activity log**. A draft opens for editing. Rejected activities are excluded. Only single-date drafts are editable in this UI.
5. Use **Reports** to download a summary PDF and detailed activity CSV. In **Reduction plan**, adjust one source at a time. The simulation does not change the inventory.

Use **Import data** for batches up to 500 rows and 1 MB. Replace the examples in the downloaded template. Keep the six headers, exact units and activity codes. Each row belongs to the selected year. For repeated identical transactions, include unique references. A failure rejects the batch before saving. The detailed CSV is an audit export, separate from the input template.

## Calculation boundaries

Quantity times a recorded factor returns kilograms. Summaries add unrounded row values and divide by 1,000 for tonnes. FY 2025–26 spans 1 April 2025 to 31 March 2026 inclusive. Dates use the Indian civil calendar, and a period-spanning record is counted at its start. Split records at financial-year and month boundaries before importing when period allocation matters.

The working inventory includes drafts, pending review, approved and locked rows. A record in a month indicates activity, not complete coverage. Dashboard percentage comparisons require a positive baseline and matching facility and source schedules populated for all 12 months. No offsets are deducted. Existing Supabase rows retain their stored kg and factor metadata. Check historical rows with missing references before relying on them.

- [CEA CO₂ Baseline Database v22, Annexure I](https://cea.nic.in/api/cdm-report-version/view-pdf/en/82) supplies location-based Indian grid CO₂ including renewable generation. A tonne per MWh equals a kilogram per kWh. Years beyond FY 2025–26 use the latest bundled value as a labelled proxy. This series omits non-CO₂ gases.
- [UK Government 2025 conversion factors](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025) supply the other defaults. The flat-file row IDs are visible in the library. LPG, landfill and paper use tonne rates divided by 1,000. Travel and freight use the stated passenger, vehicle or tonne distance. UK rates are proxies outside the UK. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- Use a custom factor for substantiated site or supplier figures. Record the source, unit and vintage. The platform does not independently validate user-entered factors.
- These are gross working estimates. Assurance, BRSR filing, market-based Scope 2 calculations, a complete Scope 3 inventory and carbon credit transactions require separate review. PDF text uses Latin characters. Use UTF-8 CSV or JSON for source text in all scripts.

## Verification and code map

`src/inventory/model.ts` defines factors and aggregations, `useWorkspace.ts` handles storage and mutations, and `csv.ts`, `backup.ts` and `pdf.ts` define file formats. The PDF embeds static instances of Inter under the SIL Open Font License in `src/assets/fonts`. The landscape is an original generated illustration. The main interface uses the existing React, Vite, Radix and Supabase stack.

The Node tests cover dates, conversions, aggregate consistency, imports, backup integrity and formula escaping. Browser checks require Python Playwright and Chromium. Start the production preview on port 4173, then run the following.

```sh
python tests/workflow.py 4173
python tests/organizations.py 4173
python tests/billing.py 4173
python tests/landing.py 4173
```

The organization and billing tests intercept outgoing requests and use synthetic users. They require a build with Supabase enabled. Dummy settings such as a syntactically valid HTTPS URL under `.invalid` and a placeholder public key suffice for this intercepted test. They do not verify real merchant charges or live row-level security.

The previous dashboard, compliance generator, and marketing prototypes remain in source for reference. Main routes now lead to the inventory. The prior industry calculator is at `/tools/industry`. The old marketplace, knowledge, supplier, integrations and CBAM paths redirect to the platform overview. Browser clients cannot write payment records, register issued PDFs or write directly to the ledger. Earlier implementation summaries describe the previous version.
