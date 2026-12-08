# Continuity

Last updated: 2026-12-08

## Current objective

Ship a small, complete, deployable MVP (auth, finance, tasks, calendar, time tracking, insights) on free infrastructure.

## Phase

Phases 0-3 implemented. **Next: verify against a real Supabase stack (Phase 1-3 exit check), then Phase 4.**

## Completed

- Docs: PRD, implementation plan, architecture, schema, ERD, financial model, security, free-tier limits, local setup, deployment, backup, 3 ADRs.
- Foundation: Next.js 16 + strict TS + Tailwind 4 + shadcn/ui (Radix), env validation, next-intl (vi default, en), theme switching, proxy (i18n + session refresh +
  auth gate), Google OAuth routes, security headers, PWA manifest + icons, CI workflow.
- Database (5 migrations): allowlist, profiles/preferences, wallets, categories, ledger, transfers, atomic idempotent finance functions, projects, tasks,
  calendar events, time entries + timer functions, analytics functions, RLS everywhere.
- UI: shell (sidebar, topbar, bottom tabs, quick add), overview, wallets, transactions (filters, pagination, delete), tasks + projects, calendar
  (day/week/month), time tracking, insights, settings, CSV/JSON export.

## Interface refresh (2026-12-07)

- Updated the shared light/dark design tokens, typography, navigation, cards, and sign-in layout with Testhub as a visual reference. DailyPilot branding, Google OAuth, and authenticated workflows remain in place.
- Added language and theme controls to sign-in. Changing language preserves the sign-in destination and error state.
- Verified locally: `pnpm lint`, `pnpm typecheck`, `pnpm test` (120 tests), `pnpm build`, and 16 Playwright tests against the production build (14 smoke checks and 2 authenticated journeys using local Supabase). Checked the login layout in the browser at desktop and mobile widths.

## UI polish (2026-12-08)

- The sign-in page and dashboard navigation display the mixed-case `DailyPilot` wordmark.
- Amount fields group whole VND with dots as users type (for example, `1.000.000`) in either language. Transactions and transfers still require positive amounts; opening balances can be negative.
- Shared dropdowns use the light/dark palette, rounded popovers, and clear focus and selected states. Form selects still use native keyboard controls and keep the OS picker on touch devices and browsers without customizable select support.
- Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (124 tests), `pnpm build`, and 16 Playwright tests against the production build on desktop and mobile with an isolated local Supabase stack.

## Wallet type filter (2026-12-08)

- Added a wallet type filter (`cash`, `bank`, `e_wallet`, `savings`, `credit_card`, `other`) to `/wallets` using `NativeSelect`, preserving the `archived=1` toggle.
- Vertically centered selected labels in shared desktop select triggers without changing the native mobile picker.
## Edit, refund, categories, Pomodoro & notifications (2026-12-08)

- Added edit dialogs/forms for transactions (`update_transaction`), transfers (`update_transfer`), tasks (`updateTask`), and calendar events (`updateEvent`).
- Added expense refund recording (`refund_of_id`) from `TransactionList` and refund badge indicators.
- Added custom category management (`CategoryManager` on `/transactions` and `/settings`) supporting create/edit/archive/restore while keeping the 12 seeded default categories protected.
- Exposed Pomodoro durations (`focus_minutes`, `short_break_minutes`, `long_break_minutes`) in Settings and Time Tracking, and wired `NotificationMenu` to live overdue tasks, due-today tasks, today's events, and running timer status.

## In progress / pending

- Not started: budgets, debts, savings, recurring transactions, focus sessions, habits, goals, Telegram, Google Calendar.

## Decisions

- No repository classes; services take a Supabase client (ADR 0001). Ledger is source of truth, balances derived (ADR 0002).
- DB tests run on PGlite, not the Supabase stack (ADR 0003).
- `cacheComponents` and `partialPrefetching` were turned off in `next.config.ts` (scaffold default): all data is private per user.
- Locale detection is off so Vietnamese is always the default.
- Native `<select>`/`<input type=date>` used for forms (mobile pickers, accessibility, form posting).
- `shadcn init` produced a `cn` import from an npm package named `cn`; replaced with the standard `clsx` + `tailwind-merge` helper in `src/lib/utils.ts`.

## Known issues

- No authenticated flow has been run end to end (no Docker daemon, no Google credentials). Server actions, RLS through PostgREST, and the OAuth callback
  with a real session are untested.
- `src/types/database.ts` is hand-written; `supabase gen types` works now but the output was not yet diffed against it.
- Layouts were checked by DOM measurement (no horizontal overflow, h1 present, no console errors on 8 pages at 1280px and 390px), not by eye.
- `.env.local` holds placeholder values (gitignored) so builds and smoke tests run; replace with real values.
- Vercel Hobby commercial-use terms were not verified in detail.

## Verification results (2026-12-07)

| Command | Result |
| --- | --- |
| `pnpm lint` | passed |
| `pnpm typecheck` | passed |
| `pnpm test` | 109 tests passed (unit + 42 PGlite integration) |
| `pnpm build` | passed |
| `pnpm test:e2e` (against `next start`, desktop + mobile) | 12 passed on the final build |
| `supabase start/db reset` | **not run** (Docker daemon unavailable) |

## Next recommended actions

1. Start Docker, run `pnpm db:start && pnpm db:reset`, run `pnpm db:types` and reconcile `src/types/database.ts`.
2. Configure Google OAuth, sign in, and manually walk: wallet -> income -> expense -> transfer -> task -> timer -> dashboard. Fix what breaks and add
   authenticated Playwright journeys.
3. Add edit/refund/category UIs, then start Phase 4 (budgets first).
4. Run `pnpm exec supabase db push` to a free hosted project and follow the deployment docs.
