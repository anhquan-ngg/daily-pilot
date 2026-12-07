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