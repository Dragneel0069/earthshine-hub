---
name: zerograph-backend-migrator
description: Autonomously migrates ZeroGraph (earthshine-hub) off Lovable Cloud onto standalone Supabase, Google Gemini API, direct Razorpay, and Google Cloud Run, including PostgreSQL 17 backup restoration with auth.users password hash preservation, Edge Function deployment, secret wiring, and frontend cutover.
---
# ZeroGraph Autonomous Backend Migration & Deployment

Use this skill to execute the full end-to-end migration of `Dragneel0069/earthshine-hub` off Lovable Cloud onto standalone Supabase, Google Gemini API, direct Razorpay, and Google Cloud Run.

## Prerequisites & Safety Rules

- **Never commit** database backups (`*.backup`, `*.backup.zip`, `*.sql` dumps) or secret values (`GEMINI_API_KEY`, `RAZORPAY_KEY_SECRET`, `SUPABASE_ACCESS_TOKEN`, DB passwords) to git or print them in logs.
- **Keep Lovable Cloud intact** until the new Supabase backend and frontend are verified live.
- **Missing secrets**: Never ask the user to paste keys in chat; use `<credential-card kind="raw_secret" ...>` for any missing key needed for Supabase secrets (`GEMINI_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, or `SUPABASE_ACCESS_TOKEN` if Supabase CLI secret management is needed).
- **Google Cloud guardrails**: Follow `google-cloud-onboarding`, `get-project`, `add-billing`, `gcloud`, and `cloud-run-deploy` skills (always confirm in chat before creating a billed GCP project, linking billing, or enabling APIs on BYOP).

## Step 1: Prepare Repository Baseline

1. Ensure the workspace is on branch `migrate/off-lovable` (or `main` if already merged):
   ```bash
   git fetch origin
   git checkout migrate/off-lovable || git checkout -b migrate/off-lovable origin/migrate/off-lovable
   ```
2. Verify no Lovable runtime dependencies remain and baseline checks pass:
   ```bash
   npm ci && npm run typecheck && npm test && npm run lint && npm run build
   ```

## Step 2: Provision or Connect Standalone Supabase Project

1. If **Supabase MCP** tools are loaded in this conversation:
   - List organizations and existing projects first.
   - Unless the user specified an existing empty project ref, create a new Supabase project named `zerograph` in region `ap-south-1` (Mumbai) and wait until it is healthy/active.
   - Retrieve the project ref, API URL (`https://<ref>.supabase.co`), and publishable/anon key.
2. If Supabase MCP is not loaded, use `SUPABASE_ACCESS_TOKEN` with `npx --yes supabase@latest` or `https://api.supabase.com/v1` to list/create the project in `ap-south-1`.

## Step 3: Restore Lovable Cloud PostgreSQL 17 Backup (Preserving User Logins)

1. Locate the uploaded backup archive (e.g., `/home/antigravity/upload/*/*.backup.zip` or `*.backup`).
2. Obtain the Postgres connection URI for the new Supabase project. Prefer the **IPv4 Session Pooler** URI (`postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require`) if direct `db.<ref>.supabase.co` IPv6 is unreachable from the VM.
3. Run the verified autonomous restorer:
   ```bash
   DATABASE_URL="<postgres-uri>" python3 scripts/restore-lovable-backup.py "<path-to-backup.zip>"
   ```
   This script automatically:
   - Inserts `auth.users` (preserving `encrypted_password` hashes) and `auth.identities` using only non-generated columns matching the target Supabase `auth` schema, BEFORE attaching `on_auth_user_created`.
   - Restores `public`, `zg_private`, `drizzle`, extensions (`vector`, `pg_cron`), RLS policies, functions, triggers (including `on_auth_user_created`), and table data with `--no-owner`.
   - Schedules the `zerograph-daily` (`15 1 * * *`, `select zg_private.maintain();`) `pg_cron` job.
   - Prints and verifies row-count parity (no PII logged) and exits non-zero on any mismatch.
4. If no backup file was supplied (fresh DB), push migrations instead via `npx --yes supabase@latest db push --include-all`.

## Step 4: Configure Secrets & Deploy All 4 Edge Functions

1. Set Edge Function secrets (via `npx --yes supabase@latest secrets set --project-ref <ref>` or Management API):
   - `GEMINI_API_KEY=<key>` (required for `rag-chat`; optional `GEMINI_MODEL=gemini-2.5-flash`)
   - `RAZORPAY_KEY_ID=<rzp_live_...>` and `RAZORPAY_KEY_SECRET=<secret>` (optional; omit to keep `/billing` safely disabled)
   - `ALLOWED_ORIGINS=<https-frontend-url>` (add once Cloud Run URL is known)
2. Deploy all 4 functions with `verify_jwt = false` (`--no-verify-jwt`), matching `supabase/config.toml` (all auth/role checks run inside each function):
   - `business-billing`
   - `issue-inventory`
   - `rag-chat`
   - `rag-embed`
   (Or run `SKIP_DB_PUSH=1 SUPABASE_PROJECT_REF=<ref> bash scripts/deploy-supabase.sh`.)

## Step 5: Wire Frontend to Standalone Supabase & Verify Build

1. Update `supabase/config.toml` (`project_id = "<new-ref>"`).
2. Update `.env` with the new public browser credentials:
   - `VITE_SUPABASE_PROJECT_ID="<new-ref>"`
   - `VITE_SUPABASE_URL="https://<new-ref>.supabase.co"`
   - `VITE_SUPABASE_PUBLISHABLE_KEY="<new-publishable-or-anon-key>"`
3. Rebuild and verify:
   ```bash
   npm run typecheck && npm test && npm run lint && npm run build
   ```

## Step 6: Deploy Frontend to Google Cloud Run & Finalize Auth/CORS

1. Ensure the active Google Cloud project is configured and billed (confirm with the user before creating a billed project, linking billing, or enabling APIs).
2. Deploy using `scripts/deploy-cloudrun.sh` (or `cloud-run-deploy` skill with `gcloud alpha run deploy --source . --no-build --base-image=nodejs22 --run-upload`).
3. Once the live Cloud Run URL (`https://<service>-...run.app` and any mapped `.cloud.run` domain) is live:
   - Update `ALLOWED_ORIGINS` in Supabase Edge Function secrets to include the live frontend URL(s).
   - Update Supabase Auth **Site URL** and **Redirect URLs** to include `<LIVE_URL>`, `<LIVE_URL>/dashboard`, `<LIVE_URL>/reset-password` (plus `https://zerograph.in` / `https://www.zerograph.in`).

## Step 7: Smoke-Test, Commit & Report

1. Smoke-test `POST https://<new-ref>.supabase.co/functions/v1/business-billing` with `{"action":"availability"}` and confirm HTTP 200 `{"ready":...,"version":2}`.
2. Verify the live Cloud Run URL serves `/` and `/dashboard` with HTTP 200.
3. Commit the updated `.env` and `supabase/config.toml` (no secrets, no backups) to `migrate/off-lovable` and push to `origin`.
4. Report the live URLs, verification counts, and remind the user to configure Google OAuth in Supabase Auth (`https://<new-ref>.supabase.co/auth/v1/callback`) for `zerograph.in@gmail.com` owner access before retiring Lovable Cloud.
