# Database schema

Source of truth: [supabase/migrations](../../supabase/migrations). Conventions: `snake_case`, UUID keys, `timestamptz` for instants,
`date` for calendar days, money as `bigint` whole units capped at 2^53-1, explicit `ON DELETE`, RLS on every table.

| Table | Responsibility | Key invariants | Delete behaviour |
| --- | --- | --- | --- |
| `allowed_emails` | Registration allowlist | lowercase, valid shape; not client-readable | n/a |
| `profiles` | Public mirror of the auth user | `id = auth.users.id`; email not client-writable | cascades from `auth.users` |
| `user_preferences` | Locale, timezone (validated), currency, theme, week start, Pomodoro lengths | CHECK ranges; timezone trigger | cascades |
| `wallets` | Money containers | unique active name per user; currency/owner immutable; opening balance within safe range | `RESTRICT` when ledger rows exist (archive instead) |
| `categories` | Income/expense categories | unique active name per kind; `system_key` for translated defaults | `RESTRICT` when used |
| `transfers` | Header of a wallet-to-wallet move | `from <> to`; amount > 0; idempotency key unique per user | cascades legs |
| `transactions` | **Canonical ledger** | amount > 0; type/transfer shape CHECKs; refunds only on income; generated `signed_amount` | `transfer_id` cascades; `refund_of_id` RESTRICT |
| `interest_terms`, `interest_postings` | Effective wallet terms and audited credits | one version per effective date; immutable after posting | no client deletes |
| `debt_accounts`, `debt_terms` | Managed liability wallets, creditor data, and rate history | one account per wallet; ordered terms versions | no client deletes |
| `debt_statements`, `debt_interest_charges` | Statement snapshots and dated interest charges | one statement per cycle; charges are immutable | no client deletes |
| `debt_repayments` | User-directed principal/interest allocations and reversals | unique idempotency key per user; matched amount and allocation; one reversal per payment | no client deletes |
| `projects` | Task grouping | unique active name | `RESTRICT` when tasks exist |
| `tasks` | Work items | status/priority enums; `completed_at` synced by trigger | cascades |
| `calendar_events` | Timed or all-day events | timed XOR all-day CHECK; end after start | cascades; task link `SET NULL` |
| `time_entries` | Timers and manual entries | one running timer per user (partial unique index); end after start | cascades; links `SET NULL` |

Views: `wallet_balances` (`security_invoker`). Functions: see [FINANCIAL_MODEL](./FINANCIAL_MODEL.md) and the analytics migration.

## Indexes

Every RLS and join column is indexed: `(user_id, occurred_on desc, created_at desc, id)` for ledger listing, wallet/category/refund
foreign keys, `(user_id, status, due_on)` for tasks, partial indexes for timed vs all-day events and running timers.

## RLS strategy

- Direct CRUD (own rows only): `wallets`, `categories`, `projects`, `tasks`, `calendar_events`, `time_entries`
  (inserts require `ended_at is not null`; running timers use `start_time_entry`).
- Read-only for clients: `transactions`, `transfers`, wallet/report views, and all interest/debt tables; mutations are via owner-scoped RPCs.
- No application access to the `finance_private` schema, including scheduler state and logs.
- Own row, column-limited update: `profiles`, `user_preferences`.
- No client access: `allowed_emails`.

## Type generation

`src/types/database.ts` is currently hand-maintained because the Supabase CLI needs Docker. Once Docker is available run
`pnpm db:types` and diff the output against it.