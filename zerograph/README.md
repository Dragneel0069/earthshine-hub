# ZeroGraph
Standalone Next.js site and Node API with a separately compiled React inventory client. Based on Dragneel0069/earthshine-hub at 9e7e6e3ec01f1c47ffd31423678f6063f7874931. The existing workspace, account flows, database schema, security policies and calculation library are reused. The homepage, estimate endpoint and Node integration are new.

## Run
Use Node 24. Run `npm ci`, `npm test`, `npm run build`, then `npm start`. For development use `npm run dev`. The inventory client compiles at startup. Restart after editing client files. Use /demo with fictional data or /calculator locally. Local storage is browser-specific. Export a backup before changing origins.

## Staging
Use a separate Vercel project at this directory with the Next.js preset. Provide these environment variables through the host, never in source control.

- VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are public client settings needed at build time.
- SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are server settings for the same project. Keep the service role secret.
- APP_ORIGIN is the exact staging origin without a trailing slash. Direct Razorpay uses RAZORPAY_CONNECTION_KEY_ID and RAZORPAY_CONNECTION_KEY (secret). Checkout is disabled without live credentials. Use mocked requests for staging. Confirm plan identifiers and webhook reconciliation before accepting payments.
- Optional rag-chat uses OPENAI_API_KEY in Supabase. Review provider data handling before enabling. Auxiliary edge functions remain under client/supabase/functions. The billing and report handlers run in Node at /api/business-billing and /api/issue-inventory.

## Migration and rollback
1. Confirm ownership of the current Supabase project. Prefer retaining the existing database and Auth tenant. For a new tenant, back up the database, Auth users, storage and functions separately. Restore into isolation first. Compare migration history against client/supabase/migrations before applying missing changes.
2. Reconcile user and organisation IDs, memberships, emission totals by year and scope, report IDs, document hashes, storage objects and open orders. Test cross-organisation isolation, email redirects, password recovery, permissions, report verification and signed downloads.
3. Verify the new origin in Supabase Auth. Test staging routes on clean devices and browsers with the old service worker. Keep the previous deployment and DNS values available. Freeze writes for any final data copy, reconcile, then switch the domain only after approval.
4. If checks fail, stop new writes, reconcile changes since cutover and restore the previous DNS target. Do not overwrite customer data with an older snapshot.

## Hosting checks

For a GitHub checkout use the zerograph directory as the Vercel project root. For a standalone archive use its root. Use a separate Vercel project and keep the existing production domain unchanged. Set the VITE_ variables in the build environment or in client/.env.local for local work. Never place the service role in a client file.

Run `node check-host.mjs` with public variables exported to check Supabase Auth. Add `--server` for server variable presence checks. After starting the build, run `node test-api.mjs` with TEST_ORIGIN set to the preview origin. These checks do not create accounts or place orders. Confirm the exact preview URLs for /dashboard and /reset-password are allowed in Auth. Avoid broad redirect wildcards.

The connected destination has a consolidated migration baseline. Do not replay the 29 historical migrations without a schema comparison. The local Supabase project name does not select a remote database.

## Git previews

The Vercel project zerograph-rebuild uses the zerograph directory on the zerograph-rebuild branch. Push changes there for review. The main branch continues to host the original code. The standalone zerograph-preview deployment is a separate snapshot. Check the deployment commit before reviewing a preview.

For a protected preview, sign in to Vercel before opening /demo, /calculator and /login. Under FY 2025–26, 1,000 kWh of grid electricity should return 675 kg CO₂. Confirm email and Google sign-in with an authorised test account before cutover.

The Vercel build is restricted to previews. It checks the public Supabase Auth settings before compiling. If a push is skipped because Vercel classified it as production, create a preview explicitly from the same branch. Keep the production guard until the migration has been verified.
