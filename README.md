# DailyPilot

**Take control of every day.** A personal life dashboard for money and time: wallets, transactions, transfers, tasks, calendar,
time tracking and insights. Vietnamese first, English second; installable as a PWA.

> Status: Phases 0-3 of the roadmap are implemented (see [CONTINUITY.md](./CONTINUITY.md)). The database layer is verified against real
> Postgres in tests; the core journey (wallet, income, expense, transfer, task, timer, dashboard) passes in Playwright against a local Supabase stack.

## Features

Google sign-in with an email allowlist, profile/preferences (language, theme, timezone), wallets with derived balances, income/expense
transactions with search/filters/pagination, atomic idempotent transfers, overview dashboard (today/week/month/year/custom), tasks and
projects, day/week/month calendar, persistent timers and manual time entries, insights, CSV/JSON export. See
[docs/PRODUCT_REQUIREMENTS.md](./docs/PRODUCT_REQUIREMENTS.md) for the full status table.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind CSS 4 · shadcn/ui · next-intl · Recharts · Zod · Supabase (Postgres, Auth, RLS) ·
Vitest · PGlite · Playwright · pnpm.

## Architecture

Modular monolith: `UI -> Server Action/Route Handler -> module service -> Supabase (RLS) -> Postgres`. Invariants (ledger integrity, one timer per
user, ownership) live in the database. Details: [docs/architecture/SYSTEM_ARCHITECTURE.md](./docs/architecture/SYSTEM_ARCHITECTURE.md),
[docs/database/SCHEMA.md](./docs/database/SCHEMA.md), [docs/database/FINANCIAL_MODEL.md](./docs/database/FINANCIAL_MODEL.md).

## Getting started

Prerequisites: Node 22+, pnpm, Docker (for the local Supabase stack), a Google OAuth client. Full steps in
[docs/development/LOCAL_SETUP.md](./docs/development/LOCAL_SETUP.md).

```bash
pnpm install
cp .env.example .env.local
pnpm db:start && pnpm db:reset
pnpm dev
```

## Environment variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon/publishable key (safe in the browser; RLS protects data) |
| `NEXT_PUBLIC_SITE_URL` | Public origin of this app |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `_SECRET` | Local Supabase CLI only; hosted projects set these in the dashboard |

The app validates its variables at startup (`src/config/env.ts`). No service-role key is used.

## Testing

`pnpm test` runs unit tests and database integration tests (all migrations on in-process Postgres, RLS via role switching; no Docker needed).
`pnpm test:e2e` runs Playwright smoke tests against `E2E_BASE_URL` or a dev server.

## Deployment

Vercel Hobby + Supabase Free, deployed by GitHub Actions on push to `master` ([CI_CD.md](./docs/deployment/CI_CD.md)): [VERCEL.md](./docs/deployment/VERCEL.md), [SUPABASE.md](./docs/deployment/SUPABASE.md),
[BACKUP_AND_RESTORE.md](./docs/deployment/BACKUP_AND_RESTORE.md). Free tiers have no uptime or backup guarantees:
[FREE_TIER_LIMITATIONS.md](./docs/FREE_TIER_LIMITATIONS.md).

## Known limitations

- Google OAuth was not exercised (no credentials); authenticated E2E uses a local password user. Calendar and settings pages load but have no
  interaction tests.
- No UI yet for refunds, category management, or editing existing transactions/tasks/events.
- Budgets, debts, savings goals, recurring transactions, focus sessions, habits, notifications and integrations are not built.
- No service worker: the PWA is installable but has no offline support. No data import. Hard deletes leave no audit trail.
- `src/types/database.ts` is hand-maintained until `supabase gen types` can run.
- Mobile/desktop layouts were checked only on the login page.