# DailyPilot - Product Requirements

**Tagline:** Take control of every day. **Vision:** a personal life operating system for money and time.

## Scope of this document

This is the working summary of what is built, what is deliberately deferred, and the rules the code enforces.
The full original brief lives with the project owner; where this file and the code disagree, fix this file.

## Users and constraints

- Individual users; the first deployment is single-user, but every table is multi-user ready (ownership + RLS).
- Primary language Vietnamese, secondary English. Default timezone `Asia/Ho_Chi_Minh`, default currency VND.
- Infrastructure budget: $0/month (Vercel Hobby + Supabase Free). No always-on server.
- Access is gated by an email allowlist enforced in the database (see [SECURITY.md](./SECURITY.md)).

## MVP status

| Area | Status | Notes |
| --- | --- | --- |
| Google sign-in, sessions, protected routes | Implemented | Needs Google OAuth credentials to run end to end |
| Email allowlist | Implemented | DB trigger on `auth.users` |
| Profile + preferences (locale, timezone, currency, theme) | Implemented | Stored in `user_preferences` |
| Vietnamese / English | Implemented | `next-intl`, key parity test |
| Light / dark / system theme | Implemented | `next-themes` + design tokens |
| Responsive shell (sidebar, topbar, bottom tabs, quick add) | Implemented | |
| Wallets (create, edit, archive, balances) | Implemented | Balances derived from ledger |
| Transactions (income, expense, edit, delete, search, filters, pagination) | Implemented | Writes via DB functions |
| Transfers | Implemented | Atomic, idempotent |
| Refunds | Database + analytics | No UI yet (see Known limitations) |
| Overview dashboard + ranges | Implemented | Today / week / month / year / custom |
| Tasks + projects | Implemented | List views; Kanban deferred |
| Calendar (day / week / month, all-day, categories) | Implemented | Event editing and recurrence deferred |
| Time tracking (persisted timers, manual entries) | Implemented | One running timer per user |
| Insights (finance + productivity) | Implemented | SQL aggregation |
| CSV / JSON export | Implemented | |
| PWA manifest and icons | Implemented | No service worker (no offline claims) |
| Budgets, debts, savings, recurring | Phase 4 | Not started |
| Focus / Pomodoro, habits, goals | Phases 3-5 | Not started |
| Notifications, Telegram, Google Calendar | Phase 6 | Not started |

## Business rules (enforced in the database)

1. Wallet balance = opening balance + sum of signed ledger entries. It is never stored.
2. A transfer is one header row plus two ledger legs and is never income or expense.
3. Income/expense amounts are positive whole units (VND dong), at most 2^53-1.
4. A wallet's currency and owner cannot change; archived wallets accept no new entries.
5. Refunds reference an expense and can never exceed it in total.
6. A user can have at most one running timer.
7. Calendar events are either timed (`timestamptz`) or all-day (`date`), never both.

See [FINANCIAL_MODEL.md](./database/FINANCIAL_MODEL.md) for the accounting definitions.