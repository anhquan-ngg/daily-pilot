# Vercel deployment (Hobby)

1. Import the GitHub repository into Vercel (framework: Next.js, package manager: pnpm).
2. Set environment variables for Production and Preview:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (your production origin)
3. Deploy, then add the production URL to Supabase redirect URLs (see [SUPABASE.md](./SUPABASE.md)).
4. Preview deployments get new origins; add them to the Supabase redirect list only if you need to sign in there.

Notes:

- No cron is configured yet (Phase 6). Do not add paid Vercel features.
- `verify` uses placeholder public env values and needs no secrets; deploy jobs need the secrets listed in CI_CD.md.
- Deployments run from GitHub Actions on push to `master`: see [CI_CD.md](./CI_CD.md).