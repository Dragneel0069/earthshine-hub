# ZeroGraph deployment checklist

This branch targets the independent Mumbai project `hgupqzkbphxhnesrbkba`. Only the public client settings belong in the Vite build. A merge may publish the site. Keep the original backend available until production checks pass.

## Before publication

1. Confirm the deployment uses the three Vite values from this branch. Hosting environment overrides take precedence. The project URL must be `https://hgupqzkbphxhnesrbkba.supabase.co`. Check the built assets for the intended project reference.
2. The destination has a consolidated database baseline including the dashboard owner migration and the Drizzle admin-only document policies. Do not replay historical migrations or run an unattended database push. Some historical migrations reset old tables. Compare migration history with the remote baseline before applying any future delta. Use a server-only `DATABASE_URL` for Drizzle tooling.
3. Check new source writes since the export, including signups, private enquiries, usage, and ledger rows. Reconcile changes before switching. Never restore old sessions, provider secrets or export buckets. Keep database backups outside the repository.
4. In Supabase Auth set Site URL to `https://zerograph.in` and allow the root, `/dashboard` and `/reset-password` on the canonical origin. Include the www equivalents if served. Check the production SMTP sender, email confirmation and password reset. Enable Google with the authorized callback `https://hgupqzkbphxhnesrbkba.supabase.co/auth/v1/callback`. Verify the designated owner with a fresh Google login. Existing customers must sign in again.
5. In Edge Function secrets configure the live Razorpay key pair per README. Check the availability action before offering checkout. Do not make a real purchase during smoke testing. Only add extra browser origins through `ALLOWED_ORIGINS` for trusted hosts.
6. For chat use a server-only `GEMINI_API_KEY` with optional `GEMINI_MODEL`, or configure all three of `RAG_CHAT_COMPLETIONS_URL`, `RAG_CHAT_MODEL` and `RAG_CHAT_API_KEY` for a trusted HTTPS chat-completions provider. A partial custom configuration keeps chat offline. Only enable a provider approved to receive document excerpts.
7. Check a returning account, owner access, organization membership, report verification and billing availability on a controlled preview. Compare source and destination totals again. Schedule the transition to avoid new source writes during the final check.

## Switch and recovery

Publish only after the checks pass. Confirm production requests go to the new project. Keep exactly one copy of the `zerograph-daily` job running. It is paused on the destination during preparation. Check email delivery and identity, billing, reports and enquiry writes again. If rollback is needed, pause new writes, reconcile activity after the switch, restore the previous deployment and its scheduler, and retain both databases for recovery. Never drop a database to roll back a web deployment.
