# Supabase deployment

1. Create a project on the **Free** plan (review [FREE_TIER_LIMITATIONS](../FREE_TIER_LIMITATIONS.md); do not enable paid add-ons).
2. Link and push migrations:
   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <ref>
   pnpm exec supabase db push --remote
   ```
3. **Add yourself to the allowlist before first sign-in** (SQL editor):
   ```sql
   insert into public.allowed_emails (email) values (lower('you@example.com'));
   ```
4. Authentication -> Providers -> Google: enable and paste the Google client ID and secret.
5. Authentication -> URL configuration: set Site URL to your Vercel URL and add `https://<your-app>/auth/callback` to Redirect URLs.
6. Do not run `supabase/seed.sql` against the hosted project; it contains a placeholder email.
7. Verify: sign in with an allowlisted account; sign in with another account and confirm it is rejected.

The `anon`/publishable key is public by design (RLS protects data). Never put a service-role key in Vercel environment variables for this app.

## Finance catch-up

The finance scheduling migration registers `dailypilot-finance-catch-up` at minute five each hour when `pg_cron` is available. Confirm the job is active in Supabase Cron after applying the migration. The job is database-only and needs no application credentials. Each run processes up to 20 owners in UUID order, resumes from a cursor, and skips owners with an active finance write until the next sweep. An owner whose run fails is recorded in `finance_private.finance_job_retries` and retried first on the next run; a deferred (locked) owner is not queued and waits for the cursor to come back around. The interactive finance pages can catch up the signed-in owner even if Cron is unavailable.

In the SQL editor (admin only), inspect `finance_private.finance_job_runs` for the latest completion time, failed and deferred counts, and SQLSTATEs. No financial amounts or owner identifiers are logged there; records expire after 30 days. Check `cron.job_run_details` when no recent run completed. A paused project is not guaranteed to run the job; do not use it as a keep-alive. PGlite tests the worker but cannot verify the hosted Cron extension or simultaneous connections.