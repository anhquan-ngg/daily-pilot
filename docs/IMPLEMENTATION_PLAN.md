# Implementation Plan

Status is tracked in [CONTINUITY.md](../CONTINUITY.md). Each phase must end runnable, tested and documented.

## Done

- **Phase 0** - analysis, architecture, schema, ERD, financial model, docs.
- **Phase 1** - foundation: Next.js 16, strict TS, Tailwind 4 + shadcn/ui, Supabase clients, auth routes, proxy,
  i18n, theme, layout, migrations + RLS, test infrastructure, CI.
- **Phase 2** - finance MVP (without UI for refunds and category management).
- **Phase 3** - productivity MVP: tasks, projects, calendar, time tracking, insights.

## Backlog (prioritized)

1. **Verify against a real Supabase stack** (Docker + Google credentials): run migrations, sign in, run the manual QA list.
2. Refund UI, category management UI, edit-transaction UI.
3. Calendar event editing, task editing, recurring tasks/events.
4. Focus / Pomodoro sessions (table + timer UI reusing the timestamp-based approach).
5. **Phase 4** - budgets, debts, savings goals, recurring transactions, finance analytics + integrity tests.
6. **Phase 5** - habits, goals, combined insights.
7. **Phase 6** - Supabase Cron jobs, notifications, Telegram, Google Calendar sync.
8. **Phase 7** - hardening: security + accessibility + performance review, service worker decision, backup drills.

## Risks

| Risk | Mitigation |
| --- | --- |
| Free-tier pause after inactivity (Supabase) | Documented in FREE_TIER_LIMITATIONS; weekly keep-alive via cron in Phase 6 |
| Hand-maintained `src/types/database.ts` drifting from migrations | `pnpm db:types` once Docker is available; integration tests exercise the real schema |
| RLS regressions | Integration suite runs every migration on Postgres and asserts cross-user isolation |
| Next.js 16 API drift | `AGENTS.md` instructs agents to read bundled docs in `node_modules/next/dist/docs` |