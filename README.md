# ZeroGraph

Carbon accounting for Indian businesses. The repository root contains the Next.js site and API. The React inventory client, Supabase functions, migrations and integration tests live under client/.

## Development

Use Node 24 or later. Run npm ci from the repository root to install both packages. Run npm run dev to start locally. Restart after client changes. The public calculator and demo support offline account configuration.

For accounts, supply VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY at build time. Keep merchant credentials in Supabase Edge Function secrets. The hosted database has a consolidated migration baseline. Compare the live schema and deployed functions before applying changes.

## Deployment

Vercel builds main from the repository root in the zerograph-rebuild project. npm run build runs the test suite, compiles both applications, and verifies the local production server. Run npm start to serve it. See [operations](OPERATIONS.md) and [incident response](infra/INCIDENTS.md) for verification and rollback.

## API and releases

Use POST /api/v1/estimate, /api/v1/business-billing and /api/v1/issue-inventory. Existing /api/<operation> callers retain v1 semantics and status codes. Both paths return API-Version 1. The availability field version=2 describes the existing billing payload. Keep v1 responses compatible and put breaking changes behind a new path. Document a migration and retirement date before withdrawing any supported path.

Use MAJOR.MINOR.PATCH for both packages and their lockfiles. Increment major for incompatible changes, minor for backward-compatible features and patch for compatible fixes. Commit the release notes with the code. Verify the preview and deploy the same SHA to production. Run test-migration.mjs and test-api.mjs with TEST_ORIGIN=https://zerograph.in, then node infra/monitor.mjs. Tag that SHA with an annotated vMAJOR.MINOR.PATCH tag and publish GitHub release notes against the tag. Publish corrections under a fresh version.

## Production configuration

Vercel reads vercel.json at the repository root. next.config.mjs specifies page routing, legacy links and headers. infra/production.json records the external DNS, Vercel project, Supabase function versions, auth providers and daily job. Compare these values with the provider consoles after each infrastructure change. Manage secrets through the providers. Review the live Supabase baseline before applying migrations or replacing functions. See [incident response](infra/INCIDENTS.md).
