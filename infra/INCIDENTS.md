# ZeroGraph production incidents

The GitHub repository owner @Dragneel0069 is the primary responder and incident lead. Owner alerts appear in ChatGPT. No secondary responder has been designated. The owner coordinates provider escalation and approves customer communication. Treat the acknowledgement times below as internal targets measured from detection.

## Detection and triage

When enabled, the hourly check runs the production probes defined in [monitor.mjs](monitor.mjs). Repeat a failure after 30 seconds. Compare Vercel production status and aliases with [production.json](production.json), then check Supabase health and the most recent zerograph-daily run. Record the first failure time in UTC, affected workflows, last healthy release, request IDs and whether any writes succeeded. Never paste tokens, customer documents or payment details into a ticket.

- P1 covers failed estimates across both API paths, widespread downtime, possible data loss or unauthorized access. Acknowledge within 15 minutes, open the appropriate provider case immediately and update every 30 minutes.
- P2 covers a single route failure, a missed daily archive, stalled checkout after activation or a failed deployment with a healthy prior release. Acknowledge within one hour. Escalate to the provider if unresolved after one hour.
- P3 covers a configuration discrepancy without impact. Review the next business day. Billing availability must match checkoutMode in production.json. During a hold require paused=true and ready=false. Treat unexpected activation or a failed readiness check after activation as P2.

## Containment and recovery

1. Check [Vercel deployments](https://vercel.com/zerograph/zerograph-rebuild/deployments) and runtime logs by time, request ID, route and status. Compare the production SHA with the most recent healthy release. For a frontend regression roll back to that deployment in Vercel after checking database compatibility. For traffic spikes use scoped Vercel firewall controls, verify legitimate traffic and set a review time.
2. Check [Supabase](https://supabase.com/dashboard/project/hgupqzkbphxhnesrbkba) Auth, database, Edge Function logs, connection usage and cron history. For a missed archive check for overlapping runs and verify the configured job and retention policy before rerunning it. For a database incident suspend affected writes, preserve evidence and recover into an isolated project. Reconcile memberships, inventories, reports, evidence and payments before authorizing cutover.
3. For suspected exposure restrict the affected access path, preserve redacted logs, revoke affected sessions and rotate only affected credentials. Confirm application access and tenant isolation before reopening. The owner evaluates notification duties. For a payment discrepancy reconcile the provider payment and subscription IDs against receipts before allowing a retry.
4. Use [Vercel support](https://vercel.com/help) or [Supabase support](https://supabase.com/dashboard/support) with the project reference, UTC window and sanitized request IDs. Document ownership of each open action.
5. Run node infra/monitor.mjs and both test scripts with TEST_ORIGIN=https://zerograph.in. Check the affected journey manually and confirm two successive healthy checks. Record recovery time and residual impact.

## Follow-up

Within two business days of a P1 or P2 the owner completes [the postmortem](POSTMORTEM.md). Store sensitive evidence privately and commit the redacted report under infra/reviews/YYYY-MM-DD-topic.md. Track corrective work with an owner and due date. Close only after each fix has verification evidence or an explicit risk decision.
