# Local setup

## Prerequisites

Node.js 22+, pnpm 12+, Docker Desktop (for local Supabase), a Google OAuth client (for interactive Google sign-in).

## Quick start

```bash
pnpm install
cp .env.example .env.local      # then fill in values
pnpm db:start:lean              # starts local Supabase; prints the URL and anon key
pnpm db:reset                   # applies migrations and supabase/seed.sql
pnpm dev                        # http://localhost:3000
```

1. Edit `supabase/seed.sql` and put **your Google email** in the allowlist before `pnpm db:reset`; other accounts cannot sign up.
2. Create a Google OAuth client (Web), add `http://127.0.0.1:54321/auth/v1/callback` as an authorized redirect URI, and set
   `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in `.env.local` (the Supabase CLI reads them).
3. Copy the anon/publishable key printed by the start command into `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

## Choose a local stack

- **Daily development and authenticated E2E:** `pnpm db:start:lean` starts only Postgres, Auth, PostgREST, and the API gateway. It skips Studio, the test email inbox, Analytics, Realtime, Storage and Edge Functions. Use the full stack if you need any of those services.
- **Full stack:** `pnpm db:start`. To switch between modes, run `pnpm exec supabase stop` first (without `--no-backup`), then start the other mode. No database reset is needed just to switch.
- **Unit and database-integration tests only:** `pnpm test` without Docker.

On one idle Docker Desktop run, `docker stats --no-stream` reported about 190 MiB across the 4 lean containers versus 1.97 GiB across the full stack's 12 containers. This is container memory, not total Docker Desktop or WSL memory; usage varies with workload and caches.

## Without Docker

Unit and database-integration tests do not need Docker (`pnpm test` runs migrations on in-process PGlite). Without Docker you cannot sign in
or browse authenticated pages.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm lint` / `pnpm typecheck` | ESLint / `next typegen` + `tsc` |
| `pnpm test` | Unit (jsdom) + integration (PGlite) |
| `pnpm test:e2e` | Playwright smoke tests (set `E2E_BASE_URL` to test a running build) |
| `pnpm build` | Production build |
| `pnpm db:start:lean` / `pnpm db:start` | Start the lean / full local Supabase stack |
| `pnpm db:reset` | Recreate the local database from migrations |
| `pnpm db:types` | Generate types to `src/types/database.generated.ts` (diff against `database.ts`) |

## UI theme checks

Use the semantic tokens in `src/app/globals.css` for both Soft Rounded themes. Use `action` for amber fills with
ink text and `brand-ink` for links, icons, or borders that must contrast with a light surface. Keep viewport and
manifest colors in `src/config/colors.ts` in sync with those tokens. Plus Jakarta Sans handles UI text; Geist handles
aligned money figures. Cards use a 24px radius and do not cast shadows.

Check both locales at 320, 390, 768, 1024 and 1366px. Check long titles and VND values, dense filters, and short dialogs. On narrow screens, only the weekly calendar and intentional card rails should scroll sideways, not the page. Dashboard grids use the available content width so the sidebar does not squeeze cards and filters.

Below 1024px, use the menu and bottom navigation with the 56px Quick Add action. At 1024px and above, use the sidebar and the 32px topbar action. Check both triggers open the same workflow and restore focus when dismissed. Smoke checks run without Docker; authenticated tests require the local account below.

## Troubleshooting

- *"Invalid or missing environment variables"*: copy `.env.example` to `.env.local`.
- *Redirected to login in a loop*: the anon key or URL points at the wrong project.
- *Sign-in fails with "not allowed"*: your email is not in `allowed_emails`.
## Authenticated E2E

Google OAuth cannot run headless. Create a password user on the **local** stack, then run:

```bash
E2E_SUPABASE_ANON_KEY=<publishable key> E2E_EMAIL=<allowlisted email> E2E_PASSWORD=<password> E2E_BASE_URL=http://localhost:3000 pnpm test:e2e
```

Without those variables the journey spec is skipped. Never point it at a hosted project.
