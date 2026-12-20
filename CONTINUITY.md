# Continuity

Last updated: 2026-12-20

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

## Calendar drag and drop (2026-12-09)

- Day and week views are now a 24-hour time grid with an all-day row. Dragging an event moves it to another day or time, snapping to 15 minutes. Dragging the bottom edge changes the end time (minimum 15 minutes). In month view, dragging an event to another day keeps its time and length. Timed events stay timed and all-day events stay all-day. Escape cancels a drag. On touch screens, press and hold for 300 ms, then drag. Mouse and pen drags start after 4 px of movement.
- Clicking an event opens one shared edit dialog, which also has Delete. The existing edit form is still the keyboard and screen-reader way to change times.
- `rescheduleEventAction` → `rescheduleEvent` updates only the schedule columns, and only if `updated_at` still matches the version on screen. If it doesn't match, the action returns the new `stale` error code (`40001`) and the page refreshes. The UI updates immediately (`useOptimistic`) and snaps back with a toast if saving fails.
- Day names are formatted on the server and passed to the grids, and event times use `formatClock` instead of Intl. Node's ICU (77) and Chrome format `vi-VN` short weekdays differently ("Th 2" / "Thứ 2"), which caused hydration errors.
- Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (173 tests), `pnpm build`, and the full Playwright suite (18 passed, 2 skipped on purpose; this includes the new `tests/e2e/calendar.spec.ts` with mouse dragging on desktop and long-press touch dragging on mobile) against a production build and the local Supabase stack. Checked week, month and mobile layouts in screenshots.
- Limitations: no dragging in month view on phones (event chips are hidden below `sm`). Drags cannot turn timed events into all-day events or the reverse. Resizing works only on the end edge, within the day the drag started on. There is no undo toast. The week grid is cramped at 390 px, so the day view is the better choice on phones.

## PR #11 follow-up (2026-12-09)

- Calendar review fixes: closing the editor restores focus to the event (or the grid if it disappeared); old async completions cannot close a newly opened editor; pending moves cannot open an editor with optimistic times; adjacent short events use separate columns when their rendered boxes would overlap; timed form validation checks resolved instants so events across the repeated DST hour can still be edited.
- Added `pnpm db:start:lean` for normal local development and authenticated E2E. In one idle Docker Desktop measurement, the four required containers used about 190 MiB versus 1.97 GiB for the full stack. `pnpm db:start` still starts the full stack. See [local setup](./docs/development/LOCAL_SETUP.md).
- Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (178 passed), `pnpm build`, and Playwright on the production build against isolated lean Supabase (21 passed, 5 intentionally skipped by device). E2E uses local password sign-in, not interactive Google OAuth.

## Button sizing follow-up (2026-12-09)

- Calendar navigation uses the same 32 px height for Today and both arrows; the Today label keeps its natural width. Quick Add uses the standard action height on all dashboard pages and stays square and icon-only on phones.
- Matched the dashboard theme trigger to the other topbar icons and both sign-in preferences to 44 px. Aligned page actions in Transactions and Wallets, category creation, custom-range and task filters, and the timer's Start/Stop buttons. Compact pagination and row actions are unchanged.
- Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (178 passed), `pnpm build`, and Playwright on the local production build (25 passed, 5 intentionally skipped by device). Visually checked the requested Vietnamese month view at desktop and mobile sizes.

## Wallet interest and managed debt (2026-12-16)

- Wallet interest: VND bank, e-wallet and savings accounts support effective-dated nominal rates, Actual/365 Fixed, daily or period-end balances, and daily or monthly credits. The ledger keeps each calculation and the carried fractional remainder.
- Managed credit cards and pay-later wallets track purchases, daily/monthly simple or compound charges, immutable statements, optional grace and overdue balances. A repayment uses an eligible non-savings VND asset wallet, requires an explicit principal/charged-interest split, and writes both legs atomically. A correction appends a reversal.
- Overview/Insights, notifications and exports distinguish charged interest from repayments. SQL catch-up is owner-scoped; the optional hourly pg_cron job calls the same worker without external credentials. See [financial model](docs/database/FINANCIAL_MODEL.md) and [ADR 0004](docs/adr/0004-append-only-interest-and-debt.md).
- Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (236 passed), `pnpm build`, `git diff --check`, and Playwright smoke checks (14 passed, 20 skipped without local auth). Docker Desktop's daemon was unavailable, so local Supabase migration/type generation, multi-connection testing and authenticated E2E were not run. The tests exercise the SQL worker but not hosted Cron registration.
- Limits: no legacy-card conversion, public repair of closed periods, minimum payment schedule or enforced credit limit. Managed purchases, repayments and repayment reversals use today's local date. Interest wallets cannot be archived while they retain terms.

## PR #13 review follow-up (2026-12-18)

- `catch_up_interest()` and `catch_up_debts()` now return `(processed, pending)`. The services, Overview, wallet and debt pages treat data as fresh only when nothing is pending. Debt repayment, reversal and terms RPCs raise `40001` (`stale`) rather than read a position that is still behind. `debt_overview` has `catch_up_pending`, and the notification menu shows its error state instead of "nothing to report" for such debts.
- Debt ledger guard: repayments and reversals dated in a closed interest period are rejected; purchases cannot push a debt past 2^53-1; statements no longer have an upper-bound check, so catch-up cannot block a repayment. The system `Interest expense` category no longer collides with a user category of the same name.
- The finance worker queues failed owners in `finance_job_retries` and retries them first on the next run. `finance_details` assets and liabilities cover VND wallets only.
- Debt detail repayments are paged (20 per page) with reversal state looked up by original ID; asset interest history loads reversals that fall outside its 500-row window. Existing `pay_later` wallets can be renamed through `WalletForm` without allowing new `pay_later` wallets.
- Migrations were edited in place because this PR is unmerged and unreleased. Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (247 passed), `pnpm build` and `git diff --check`; local Supabase and E2E were not run.
## Zen interface refresh (2026-12-18)

- Replaced the cool palette with warm paper, stone and sage tokens plus a charcoal dark mode. Shared cards, controls, navigation and overlays use flatter surfaces, smaller radii and higher-contrast keyboard focus. Kept the Geist fonts, existing workflows and translations.
- Simplified sign-in, highlighted total balance on the overview, and updated financial charts, calendar states, transaction rows and the timer. Charts now show a localized income/expense legend.
- Verified lint (excluding the unrelated nested worktree), typecheck, 178 unit/integration tests, the production build, and 16 desktop/mobile Playwright smoke checks. Synthetic fixtures covered all eight signed-in screens, populated charts, and calendar/Quick Add sizing and focus. The 16 Playwright cases requiring local Supabase credentials were skipped because the local stack was unavailable.

## Soft Rounded interface refresh (2026-12-18)

- Replaced sage with cream, amber and earthy chart colors in both themes. Soft card and pill shapes, Plus Jakarta Sans UI text and Geist numeric text follow the new visual reference without reusing its artwork or content.
- Overview now has a localized greeting, timezone-aware calendar week links, a balance hero and pastel summary cards. Spending and time use proportional vertical bars, with the horizontal list retained for narrow containers or larger data sets. Percent labels move beneath small bars rather than exaggerating their height.
- Quick Add intentionally moves from the 32px topbar control to a 56px centered mobile action. The sizing spec still checks the desktop action and now checks the mobile placement, hit area and focus return. Other compact-control sizes stay unchanged.
- Verified lint (excluding the unrelated nested worktree), typecheck, 178 unit/integration tests, the production build and 16 Playwright smoke checks. Checked 96 text, control and chart contrast pairs. Populated synthetic browser checks passed at 360, 390, 768 and 1440px in English and Vietnamese across both themes. The 18 real Supabase cases were skipped because the local stack was unavailable.

## Responsive layout pass (2026-12-20)

- Below 1024px the dashboard uses the menu and bottom tabs without reserving sidebar width. Content grids use the main area's width, not the viewport's width; the balance hero aligns with the other panels.
- Long transaction titles and amounts stack in narrow lists. The week calendar keeps readable day columns in its own keyboard-scrollable region, and confirmation dialogs fit short viewports.
- Verified all eight signed-in pages, the three calendar views and sign-in at 320, 390, 768, 1024 and 1366px with synthetic local data. No page-level horizontal overflow remained in that matrix. Lint (excluding the unrelated nested worktree), typecheck, 178 unit/integration tests, production build and 16 Playwright smoke checks passed; 22 Supabase-dependent Playwright cases were skipped because the local stack was unavailable.

## In progress / pending

- Not started: budgets, savings goals, recurring transactions, focus sessions, habits, goals, Telegram, Google Calendar.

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
