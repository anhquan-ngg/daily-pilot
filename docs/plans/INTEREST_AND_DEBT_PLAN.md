# DailyPilot — Interest, Debt and Debt Repayment: Audit and Implementation Plan

Status: original design proposal, preserved for review. Audit baseline: `master` @ `2069151`. For the shipped-in-branch behavior and deviations, see [Financial model](../database/FINANCIAL_MODEL.md), [ADR 0004](../adr/0004-append-only-interest-and-debt.md), and [Continuity](../../CONTINUITY.md). The proposal below is not an inventory of implemented features.

## Context

DailyPilot has a ledger-based finance module: wallets, transactions, transfers and refunds. It has no concept of interest, debt or scheduled work. The owner wants four things:

1. Interest earned on bank, e-wallet and savings wallets.
2. Debts with simple or compound interest.
3. Debt repayment with a principal/interest split that the user enters by hand.
4. Reports and the dashboard updated to show interest and debt correctly.

The audit covered every finance migration, `FINANCIAL_MODEL.md`, ADR 0002, the action and service layers, the finance UI, the test harnesses and the infrastructure. It confirmed that none of this exists today.

### Decisions already confirmed by the owner

| # | Decision |
|---|---|
| D1 | Scheduling: an idempotent SQL **catch-up** function runs when the user opens a finance page, and **pg_cron** runs the same catch-up for all users. No new secrets and no paid services. |
| D2 | Audit model: interest postings, interest charges, statements and repayments are **append-only**. Mistakes are corrected with reversal rows. Ordinary income, expense and transfer rows keep today's edit/delete behaviour. A new ADR 0004 records this exception to ADR 0002. |
| D3 | A repayment can come from any non-archived wallet of the same currency **except `savings`**. A liability wallet cannot be the source. |
| D4 | A debt is **only** a credit card or a pay-later wallet. Borrowed money never enters another wallet. A purchase is an `expense` recorded on the card or pay-later wallet, and that expense is the debt. A new wallet type `pay_later` sits beside `credit_card`. |
| D5 | Interest **expense** is recognised once, when interest is charged to the liability wallet. The interest part of a repayment only settles that charge and is not counted as expense again. |
| D6 | Liability wallets can turn on a **grace period**: if a statement is paid in full by its due date, that cycle's interest is waived. |
| D7 | Day count is **Actual/365 Fixed**. A monthly rate is converted to a nominal annual rate as monthly × 12. Daily rate = nominal annual rate / 365, including in leap years. |
| D8 | Asset-side interest applies to `bank`, `e_wallet` and `savings`. |

### Recommended defaults the owner has not approved yet

These items still need a decision. The plan uses the default shown here, and each one is listed again in §17.

- **R1** The "current balance" method uses the **closing balance of the last day of the period**.
- **R2** Interest is posted on **period_end + 1 day**, so the posting never changes the balance it was calculated from.
- **R3** Rounding is **half-up to whole VND at posting time**, with the sub-dong remainder carried into the next period.
- **R4** A repayment can only allocate to interest that has **already been charged**. Accrued interest that has not been charged yet cannot be paid.
- **R5** The amount due is the **full statement balance**, or an optional minimum percentage if one is set. A statement is overdue if less than the amount due was paid by the due date.
- **R6** Use a **closed-period guard** with an explicit "Recalculate from date" action. Interest is never recalculated silently.
- **R7** **Spendable balance excludes liability wallets.** The dashboard "Total balance" is relabelled "Net worth". New cards show Assets and Liabilities.
- **R8** A negative asset balance earns nothing. Overdraft interest is not supported.

---

## 1. Executive summary

- **Reuse the existing ledger** (`public.transactions`). Interest and debt are **not** a second money system. Every balance change is still a ledger row, and balances stay derived through the `wallet_balances` view. There is no cached balance, which follows ADR 0002.
- **Debts are liability wallets.** A debt is a `credit_card` or `pay_later` wallet with a `debt_accounts` profile. Outstanding debt `L = −wallet balance`. The debt is split into charged interest `I`, which is derived from the interest-charge rows and the repayment allocations, and principal `P = L − I`.
- **Interest uses one SQL engine for both sides.** For each day d, interest = base(d) × dailyRate(d), and the period total is the sum of those daily amounts.
  - Asset `daily_balance`: base = that day's closing balance.
  - Asset `period_end_balance`: base = the balance on the last day of the period.
  - Liability `simple`: base = principal only.
  - Liability `compound`: base = principal + charged interest.

  The "frequency" setting controls when the total is **posted**:
  - Asset wallets: daily or monthly crediting.
  - Liability wallets: daily or monthly capitalisation.

  The rate is effective-dated per day, so a rate change in the middle of a period is handled exactly.
- **Postings are idempotent.** An `interest_postings` row is created per (wallet, period). A partial unique index allows only one live posting per period, and posting holds a lock on the wallet row. A period is marked processed even when its interest is 0 or waived.
- **A repayment is its own operation.** It has a `debt_repayments` header row plus two ledger legs (`transfer_out` on the source wallet and `transfer_in` on the card), linked through a new `debt_repayment_id` column. Because the legs are transfer types, every existing report already leaves them out of income and expense. One SQL function writes the header and both legs atomically, checks the allocation and the available balance, and locks the rows involved.
- **Everything runs in SQL** because pg_cron has no Node runtime. The TypeScript side only calls RPCs and validates input. The calculation engine is not duplicated in TypeScript.
- **The work is split into nine phases** (§14). The SQL foundation ships first, then the asset-wallet interest flow from start to finish, then debts, then repayments, then reports and UI. Each phase leaves `lint`, `typecheck`, `test` and `build` green.

## 2. Technology stack and architecture audit (verified)

| Area | Finding | Source |
|---|---|---|
| Framework | Next.js 16.5 App Router, React 19.3, TypeScript strict | `package.json`, `AGENTS.md` |
| Backend | Server Actions and two route handlers. No separate API server. | `src/lib/auth/action.ts` (`runAuthed`), `src/app/api/v1/export/route.ts`, `src/app/api/v1/transactions/export/route.ts` |
| Database | Supabase Postgres, migrations only | `supabase/migrations/20260101000001..6_*.sql` |
| Data access | `supabase-js` client passed into service functions. No ORM and no repositories (ADR 0001). Finance writes go only through `SECURITY DEFINER` RPCs; clients cannot write `transactions` or `transfers` directly. | `src/modules/*/services/*.ts`, `20260101000003_finance_functions.sql` |
| Auth | Supabase Auth (Google OAuth), RLS everywhere, owner from `auth.uid()` via `public.current_user_id_or_raise()` | `20260101000003_finance_functions.sql:12` |
| State | Server components, `useActionState` (`ActionForm`), `useOptimistic` (calendar only). No client store. | `src/components/shared/action-form.tsx` |
| Validation | Zod 4. `moneyInputSchema` and `isoDateSchema` in `src/lib/validation/common.ts`. DB errors mapped by `mapDbError` in `src/lib/validation/result.ts`. | — |
| Idempotency | `ActionForm idempotent` adds a hidden `idempotencyKey` (UUID). The SQL function takes `pg_advisory_xact_lock(hashtextextended(uid:key))`, and a partial unique index covers `(user_id, idempotency_key)`. | `action-form.tsx`, `create_transaction`/`create_transfer` |
| Background jobs | **None.** No `vercel.json`, no pg_cron, no `supabase/functions`, no scheduled GitHub Action, no service-role key, no `CRON_SECRET`. | Explore audit; `docs/deployment/VERCEL.md:13`; `docs/SECURITY.md` |
| Time | `user_preferences.timezone` (default `Asia/Ho_Chi_Minh`). Today is computed with `todayIn(tz)` in `src/lib/utils/dates.ts`. Ledger dates are `date`. | `20260101000001_identity.sql` |
| Money | Whole VND as `bigint`, capped at 2^53−1. No decimal library. | `20260101000002_finance_core.sql:4`, `src/lib/utils/money.ts` |
| Tests | Vitest projects `unit` (jsdom, colocated) and `integration` (PGlite, every migration applied; `auth.uid()` reads `request.jwt.claim.sub`). Playwright `desktop` and `mobile`. | `vitest.config.mts`, `tests/integration/support/db.ts`, `playwright.config.ts` |
| Deploy | CI: verify → `supabase db push` → Vercel deploy on push to `master` | `.github/workflows/ci.yml` |

**Audit scope and limits.** Fully read: every finance migration, `FINANCIAL_MODEL.md`, ADR 0002 and `tests/integration/support/db.ts`. UI, actions and infrastructure were mapped by a structured file-level survey. Nothing was run against a live Supabase project, and whether pg_cron is enabled on the hosted project was not checked. PGlite has no pg_cron and allows only one connection, so real concurrency cannot be integration-tested on PGlite.

## 3. Existing domain model

- **`wallets`**: `type ∈ {cash, bank, e_wallet, savings, credit_card, other}`, `opening_balance` (may be negative), `currency` (immutable via `wallets_guard_immutable`), `archived_at`. Wallets are written directly under RLS, not through RPCs.
  - Bank accounts and e-wallets **share this one entity** and differ only by `type`.
  - `credit_card` exists only as a label and has **no special behaviour**.
  - `savings` is the only special type: it is excluded from `spendable_balance`.
- **`categories`**: `kind ∈ {income, expense}`. `system_key` marks the 12 seeded defaults, which `CategoryManager` protects from editing.
- **`transactions`**: the canonical ledger.
  - `type ∈ {income, expense, transfer_in, transfer_out}`. `amount > 0`. `signed_amount` is a generated column.
  - `transfer_id` links transfer legs; `refund_of_id` links refunds to the expense they refund.
  - Optional `idempotency_key`.
- **`transfers`**: a header row plus two legs.
- **`wallet_balances`** view: `opening_balance + Σ signed_amount`, never cached.
- **Absent**: recurring transactions, budgets, debts, interest, a wallet detail page, statements and schedules.

## 4. Existing transaction and balance flow

- **Writes.** The UI submits an `ActionForm`, which calls a server action. The action runs `runAuthed(schema, raw, handler)`, then a service function, then `client.rpc(fn)`. The `SECURITY DEFINER` function checks ownership, archive state and category kind, then inserts ledger rows. Afterwards `revalidatePath("/", "layout")` runs.
- **Edits.** `update_transaction` changes rows in place. The type and refund link cannot change, and transfer legs are rejected. `update_transfer` rewrites both legs.
- **Reversal.** `delete_transaction` and `delete_transfer` are hard deletes; the derived balance takes care of the reversal. There is no audit trail (ADR 0002 known limitation).
- **Reports** (`20260101000005_analytics.sql` and `20260101000006_spendable_balance.sql`).
  - Income = income rows without `refund_of_id`.
  - Expense = expense rows − refunds.
  - Transfers are excluded.
  - `spending_by_category` charges a refund back to the refunded expense's category.
  - `finance_summary` returns `total_balance` and `spendable_balance`.
  - The UI side is `getFinanceOverview` in `src/modules/analytics/services/analytics-service.ts`.
- **Concurrency.** Advisory lock on the idempotency key. `FOR UPDATE` on the refunded expense. `FOR SHARE` on wallets in `assert_wallet_writable`.

## 5. Proposed domain architecture

| Concept | Implementation | Reason |
|---|---|---|
| AccountTransaction / FinancialLedger | **Reuse `transactions`.** Add the nullable links `interest_posting_id`, `debt_repayment_id` and `reversal_of_id`. | One source of truth. Balances stay derived. |
| InterestConfiguration | **`interest_terms`**: effective-dated and append-only, one row per change, for both asset and liability wallets | Historical calculations can be reproduced (A4). |
| InterestCalculationEngine | SQL functions `interest_daily_rate`, `wallet_daily_bases`, `compute_interest_period` (read-only) | Called by both the catch-up job and the preview. Exists in one place only. |
| InterestAccrual | **Not persisted.** Accrued-but-unposted interest = `compute_interest_period(last_posted_end+1 → today−1)`, previewed on read. | Persisting daily accrual rows adds volume without adding information, because accrual is a pure function of the ledger and the terms. |
| InterestPosting | **`interest_postings`**: a calculation record (segments JSON, exact amount, carry, method, status) plus at most one ledger row | Gives an audit trail and the idempotency key `(wallet, period_start)`. |
| Debt | **`debt_accounts`** (1:1 with a `credit_card`/`pay_later` wallet): creditor, credit limit, opened_on | D4: the debt is the liability wallet. |
| DebtPaymentSchedule | **`debt_statements`**: persisted snapshots per cycle (statement balance, amount due, due date). Payment **status is derived** from repayments. | A snapshot does not change when an old purchase is edited later. Deriving status avoids status-drift bugs. |
| DebtRepayment | **`debt_repayments`**: header with the allocation, two transfer-type legs, and reversals as new rows | Kept separate from transfers (C1). Atomic. |
| Job audit | **`scheduled_job_runs`**: counts only, no amounts | Monitoring without logging financial data. |

The three debt buckets, all derived per liability wallet as of a date d:

- `L(d) = −balance(d)`: total outstanding debt.
- `I(d)` = Σ interest charged (net of reversals) − Σ repayment interest allocations (net of reversals): charged interest that has not been paid.
- `P(d) = L(d) − I(d)`: outstanding principal. Purchases, cash advances and opening debt increase it. Refunds and the principal part of repayments decrease it.
- Accrued, not yet charged: from the engine preview. It is **not** part of `L` and **not** principal (B2).

## 6. Mermaid ER diagram

```mermaid
erDiagram
  profiles ||--o{ wallets : owns
  wallets ||--o{ transactions : "ledger rows"
  wallets ||--o{ interest_terms : "effective-dated terms"
  wallets ||--o{ interest_postings : "per period"
  wallets ||--o| debt_accounts : "liability profile (credit_card/pay_later)"
  wallets ||--o{ debt_statements : "cycles (liability)"
  wallets ||--o{ debt_repayments : "as source_wallet"
  wallets ||--o{ debt_repayments : "as debt_wallet"
  interest_postings ||--o| transactions : "credits/charges (amount>0)"
  interest_postings ||--o| interest_postings : "reversal_of"
  debt_repayments ||--|{ transactions : "2 legs"
  debt_repayments ||--o| debt_repayments : "reversal_of"
  transactions ||--o| transactions : "reversal_of / refund_of"
  categories ||--o{ transactions : classifies
  transfers ||--|{ transactions : "2 legs"
  scheduled_job_runs
```

## 7. Financial business rules

1. Every balance change is a ledger row. No table stores a balance.
2. Asset wallets are `cash`, `bank`, `e_wallet`, `savings` and `other`. Liability wallets are `credit_card` and `pay_later`. Interest terms can be set on `bank`, `e_wallet` and `savings` (side `earn`) and on liability wallets (side `charge`).
3. Interest earned is an `income` row in the seeded category `interest_income`, linked by `interest_posting_id`. It counts as income, and reports also show it as a separate sub-line.
4. Interest charged is an `expense` row in the seeded category `interest_expense`, posted on the liability wallet. It counts as expense when it is charged (D5).
5. A repayment's legs are transfer types, so they are never income or expense. The principal part reduces `P` and the interest part reduces `I`. Nothing is double-counted: the purchase was already an expense, and so was the interest charge.
6. A new transfer can no longer go **into** a liability wallet, because paying a card must go through a repayment. A transfer **out of** a liability wallet (cash advance) is allowed and increases `P`. Rows created before this change are left as they are.
7. Rows linked to an interest posting, a repayment or a reversal are **system rows**. `update_transaction`, `delete_transaction`, `update_transfer` and `delete_transfer` reject them.
8. **Closed-period guard (R6).** A wallet is closed through date C = max(non-reversed `interest_postings.period_end`, non-superseded `debt_statements.statement_date`). Creating, editing or deleting any ledger row on that wallet dated ≤ C raises `Interest period closed` (23514 → `period_closed`). For an edit, the guard checks both the old wallet/date and the new ones. `reopen_interest_from(wallet, date)` writes reversals for postings with `period_end ≥ date`, marks later statements `superseded_at`, and re-runs catch-up. The user must start it explicitly, and history is kept.
9. Wallet guard additions in `wallets_guard_immutable`:
   - `type` cannot change once the wallet has terms, postings, repayments or statements.
   - `opening_balance` cannot change once the wallet is closed through any date.
   - A liability wallet can be archived only when `L = 0` and nothing is accrued.

   These need a trigger because wallets are updated directly under RLS.

## 8. Interest calculation models and examples

**Rate conversion (D7).**
- `annual_nominal = rate_period = 'monthly' ? rate × 12 : rate`. The rate is stored as a percent `numeric(9,6)`.
- `daily = annual_nominal / 100 / 365`.
- An effective annual rate is **not** supported as an input. If the user enters an APR, it is treated as nominal. This is listed as Q8.
- In a leap year, the 366 days of 2028 yield 366/365 × the nominal rate.
- Month length is real: January accrues 31 days and February 28 or 29.

**Engine.** For a period [s, e] (inclusive local dates), `exact = Σ_{d=s..e} base(d) × daily(terms_at(d))`, where `terms_at(d)` is the newest `interest_terms` row with `effective_from ≤ d`. All arithmetic is `numeric` with no rounding until posting.

| Side / method | base(d) |
|---|---|
| earn, `daily_balance` | max(closing balance of d, 0) |
| earn, `period_end_balance` | max(closing balance of e, 0), the same for every d. With daily crediting this is identical to `daily_balance`. |
| charge, `simple` | max(P(d), 0) |
| charge, `compound` | max(P(d) + I(d), 0) = max(L(d), 0) |

**Periods.**
- Daily frequency: one day per period.
- Monthly frequency on the earn side: calendar months.
- Monthly frequency on the charge side: statement cycles, `(prev statement_date, statement_date]`.
- The first period starts at the first terms `effective_from`.
- `statement_day` and `due_day` are 1–31 and are **clamped to the month's last day**. For example, 31 becomes 28 or 29 in February and 30 in April.
- The due date is the first date after `statement_date` whose day equals the clamped `due_day`.

**Posting (R2, R3).**
- `posted_on = e + 1`.
- `amount = round_half_up(exact + carry_in)`, and `carry_out = exact + carry_in − amount` is stored.
- A negative result is treated as 0 and the carry is kept.
- Only `amount > 0` creates a ledger row. A zero or waived period still gets an `interest_postings` row, which marks the period processed.
- A period is posted only when `e ≤ today − 1` in the user's timezone.

**Grace (D6), charge side, monthly only.**
- If grace is off, cycle k is charged on `statement_date_k + 1`.
- If grace is on, cycle k is settled on `due_date_k + 1`. It is `waived` when the repayments dated in `(statement_date_k, due_date_k]`, net of reversals, are ≥ `statement_balance_k`. Otherwise it is charged.
- Grace together with daily capitalisation is rejected as invalid.

**Worked examples** (fixtures for the integration tests):

| ID | Setup | Calculation | Expected |
|---|---|---|---|
| E1 | Earn, `daily_balance`, 6%/yr, Jan 2027. Balance 10,000,000 on days 1–15. Deposit of 5,000,000 on Jan 16, so 15,000,000 on days 16–31. Monthly crediting. | (10M×15 + 15M×16) × 0.06/365 = 23,400,000/365 = 64,109.589 | posting **64,110** on 2027-02-01, carry −0.410959 |
| E2 | As E1 but `period_end_balance` | 15,000,000 × 31 × 0.06/365 = 76,438.356 | **76,438** |
| E3 | As E1 but entered as 0.5%/month | 0.5 × 12 = 6% nominal | identical to E1 (**64,110**) |
| E4 | Earn, daily crediting, 6%/yr, 10,000,000 | Day 1: 1,643.8356 → **1,644**, carry −0.1644. Day 2: base 10,001,644 → 1,644.1059 − 0.1644 = 1,643.9415 | **1,644**, carry −0.0585 |
| E5 | Earn, Feb 2028 (leap year), 6%/yr, 10,000,000 | 10M × 29 × 0.06/365 = 47,671.233 | **47,671** |
| E6 | Earn, rate changes from 6% to 12% effective 2027-01-16, flat 10,000,000 | 10M × (15×0.06 + 16×0.12)/365 = 77,260.274 | **77,260** |
| E7 | Charge, `simple`, 24%/yr. Card principal 20,000,000 from 2027-03-01. Statement day 31, due day 15, grace off. | March: 20M × 0.24 × 31/365 = 407,671.23 → **407,671** charged 04-01. April: 20M × 0.24 × 30/365 = 394,520.55 | **394,521** |
| E8 | As E7 but `compound` | April base 20,407,671: × 0.24 × 30/365 = 402,562.28 | **402,562** |
| E9 | As E7 with grace on. The statement of 03-31 is 20,000,000. Repayments of 20,000,000 on 04-10. | Paid in full by 04-15 | March posting `waived`, amount 0 |
| E10 | As E9 but 19,000,000 repaid | Not paid in full | **407,671** charged on 04-16 |
| E11 | Negative asset balance −500,000 all month | max(B, 0) = 0 | posting `zero`, no ledger row |

## 9. Debt and repayment business rules

**Debt fields.**

| Required field | Source |
|---|---|
| Name, description | `wallets.name`, `wallets.description` |
| Original principal | Opening debt = `max(−opening_balance, 0)`. Also shown: "total borrowed" = opening debt + Σ purchases and cash advances. |
| Outstanding principal, interest | `P`, `I` (§5) |
| Accrued interest | Preview of the unposted period |
| Rate, period, method, capitalisation frequency, grace, statement and due days, minimum % | `interest_terms` (side `charge`) |
| Creditor, credit limit, debt creation date | `debt_accounts` |
| Status | Derived: `active`, `paid_off` (L = 0 and nothing accrued), `closed` (wallet archived). Reopening a debt = un-archiving the wallet. |

**Statements and schedule.**
- Catch-up persists `debt_statements` idempotently, keyed by unique `(wallet_id, statement_date)` where not superseded. A snapshot records `statement_balance = max(L(statement_date), 0)`, `outstanding_interest`, `minimum_due` and `due_date`.
- Payment status for statement k is derived. `paid_k` = repayments net of reversals dated in `(statement_date_k, due_date_k]`, and `due_amount` = `minimum_due` or `statement_balance` (R5):

  | Status | Condition |
  |---|---|
  | `paid` | `paid_k ≥ due_amount` |
  | `partially_paid` | 0 < `paid_k` < `due_amount` and today ≤ due date |
  | `unpaid` | `paid_k = 0` and today ≤ due date |
  | `overdue` | today > due date and `paid_k < due_amount`. Overdue amount = `due_amount − paid_k`. |

- A statement with balance 0 is `paid`.
- The next payment due is the latest statement whose `due_date ≥ today`.
- Several repayments in one cycle are added together.

**Repayment validation, all inside `create_debt_repayment`.**

1. `amount > 0`, `principal ≥ 0`, `interest ≥ 0`, and `principal + interest = amount`. Otherwise: `allocation_mismatch`.
2. The source wallet must be writable, not `savings`, not a liability wallet, and in the same currency. Otherwise: `invalid_source` or `cross_currency`.
3. The debt wallet must be a writable liability wallet with a `debt_accounts` row. Otherwise: `not_liability`.
4. `occurred_on ≤ today` (user's timezone), and it must pass the closed-period guard on both wallets. Otherwise: `period_closed`.
5. The function locks both wallet rows with `FOR UPDATE`, in id order to avoid deadlocks. Then:
   - `principal ≤ max(P, 0)`, otherwise `principal_exceeds`.
   - `interest ≤ I` (charged interest only, R4), otherwise `interest_exceeds`.
   - `amount ≤ P + I`, otherwise `overpayment`. Overpayment is rejected, never silently dropped.
6. The source wallet's current balance must be ≥ `amount`. Otherwise: `insufficient_funds`.
7. Idempotency key: the same advisory-lock pattern as `create_transfer`. A replay returns the original id.

**Edge-case behaviour.**

| Case | Behaviour |
|---|---|
| Partial or full repayment | Allowed |
| Principal-only | `interest = 0` |
| Interest-only | `principal = 0` |
| Interest allocation when I = 0 | Rejected |
| Early or late repayment | Allowed. Only the derived status changes. |
| Full payoff while interest is accrued but not charged | `L` reaches 0, and the debt becomes `paid_off` only after the next posting. The UI shows "accrued interest pending" (R4). |

**Reversal.** `reverse_debt_repayment(id, occurred_on?)` creates a new `debt_repayments` row with `reversal_of_id` (unique) and the same allocation, plus opposite legs. The date defaults to the original date and must pass the guard. The function rejects a second reversal and the reversal of a reversal. To correct a repayment, reverse it and record it again; there is no edit.

**Interest posting reversal.** Only `reopen_interest_from` creates one, as an `interest_postings` row with `reversal_of_id` plus an opposite ledger row with `reversal_of_id`:
- Income becomes an expense-typed reversal.
- Expense becomes an income-typed reversal.

Reports classify a reversal row by its original row (§10), so the reversal reduces interest income or interest expense and never counts as new expense or income.

## 10. Proposed database schema

Follow `AGENTS.md`:
- `user_id → profiles(id)`, `unique (id, user_id)`, composite FKs.
- RLS on every table, `revoke all` then explicit grants.
- Indexes on RLS and join columns.
- `SECURITY DEFINER` functions with `set search_path = ''`.
- Keep `src/types/database.ts` in sync.

New migrations, never edits to existing ones:

**M7 `20261210000001_liability_wallets.sql`**
- Widen the `wallets.type` check to include `pay_later`.
- Replace `wallets_guard_immutable` with the guards in §7.9. The guards check tables that are created in M8–M10, so the trigger body is written defensively (`to_regclass`) or the trigger is replaced again in M10. Recommended: replace it in M10.
- `create or replace` `create_transfer` and `update_transfer` to reject a liability `to_wallet` (rule 6).
- Insert `interest_income` (income) and `interest_expense` (expense) for every existing profile, and `create or replace seed_default_categories` to add them for new users.

**M8 `20261210000002_interest_terms_postings.sql`**
- `interest_terms`:
  - Columns: `id`, `user_id`, `wallet_id`, `side ('earn'|'charge')`, `enabled bool`, `effective_from date`, `rate numeric(9,6) check 0..100`, `rate_period ('monthly'|'annual')`, `balance_method ('daily_balance'|'period_end_balance')` (earn only), `compounding ('simple'|'compound')` (charge only), `posting_frequency ('daily'|'monthly')`, `grace_if_paid_in_full bool` (charge only), `statement_day smallint 1..31`, `due_day smallint 1..31`, `minimum_payment_percent numeric(5,2) null` (all three charge only), `created_at`.
  - Shape checks per side, and grace ⇒ monthly.
  - `unique (wallet_id, effective_from)`, index `(wallet_id, effective_from desc)`.
  - Clients can only `select`. Writes go through `set_interest_terms`.
- `interest_postings`:
  - Columns: `id`, `user_id`, `wallet_id`, `period_start`, `period_end`, `posted_on`, `side`, `method`, `status ('posted'|'zero'|'waived'|'reversal')`, `exact_amount numeric(30,10)`, `carry_in`, `carry_out`, `amount bigint ≥ 0`, `calculation jsonb` (segments `{from, to, base, annual_rate, days, exact}`), `reversal_of_id` (self FK, unique), `reversed_at timestamptz` (set once, by a definer function only), `created_at`.
  - Partial unique index `(wallet_id, period_start) where reversal_of_id is null and reversed_at is null`. This is the idempotency guard.
  - Index `(wallet_id, period_end desc)`.
- `transactions` gains:
  - `interest_posting_id`, `debt_repayment_id` (FK added in M10) and `reversal_of_id` (self FK, unique, `on delete restrict`).
  - Replace the check `transactions_transfer_shape` with `(type in ('transfer_in','transfer_out')) = (num_nonnulls(transfer_id, debt_repayment_id) = 1)`.
  - Add check `interest_posting_id is null or type in ('income','expense')`.
  - Add partial indexes on the three new columns.
- Helper `assert_interest_period_open(user, wallet, date)`.
- `create or replace` `create_transaction`, `update_transaction`, `delete_transaction`, `update_transfer` and `delete_transfer` to call the guard and reject system rows. Keep their exact signatures, so grants are preserved.

**M9 `20261210000003_interest_engine.sql`**
- `interest_daily_rate(rate, period)`: immutable.
- `wallet_daily_bases(user, wallet, from, to, side)`: generate_series with a window sum. It returns `(day, balance, principal, charged_interest)`.
- `terms_on(wallet, d)`.
- `compute_interest_period(user, wallet, from, to)`: read-only. Returns the exact amount and segments.
- `post_interest_period(...)`: internal.
- `catch_up_wallet_interest(user, wallet, today)`: internal. Locks the wallet `FOR UPDATE` and takes `pg_advisory_xact_lock('interest:'||wallet)`. It loops over completed unposted periods and, for liability wallets, writes statements before the settlement for each cycle.
- User-facing functions, granted to `authenticated` and taking the owner from `auth.uid()`:
  - `catch_up_interest()` and `catch_up_debts()`: all of the user's wallets, today computed from `user_preferences.timezone`. Each call is capped (62 periods per asset wallet, 400 steps per debt wallet) and returns `(processed, pending)`. `pending` is true while a completed period is still unwritten, so callers must treat "no error" and "caught up" as different results. The debt repayment, reversal and terms RPCs raise `Interest catch-up incomplete` (40001, `stale`) instead of reading a position that is still behind.
  - `preview_interest(wallet)`: accrued to today − 1.
  - `set_interest_terms(...)`: `effective_from` must be > the closed-through date. A change to method or frequency must start on a period boundary.
  - `reopen_interest_from(wallet, date)`.

**M10 `20261210000004_debts.sql`**
- `debt_accounts`: `wallet_id` unique, composite FK, `creditor text ≤120`, `credit_limit bigint null`, `opened_on date`, timestamps. Updates go through RLS, and only metadata can change.
- `debt_statements`: `id`, `user_id`, `wallet_id`, `cycle_start`, `statement_date`, `due_date`, `statement_balance`, `outstanding_interest`, `minimum_due`, `superseded_at`, `created_at`. Partial unique index `(wallet_id, statement_date) where superseded_at is null`.
- `debt_repayments`:
  - Columns: `id`, `user_id`, `source_wallet_id`, `debt_wallet_id`, `amount`, `principal_amount`, `interest_amount`, `occurred_on`, `note`, `idempotency_key`, `reversal_of_id` (unique, self FK), `created_at`.
  - Check `amount = principal_amount + interest_amount`, all ≥ 0, `amount > 0`, `source ≠ debt`.
  - Indexes `(debt_wallet_id, occurred_on)` and `(source_wallet_id)`, plus the idempotency unique index.
- Add the `transactions.debt_repayment_id` FK, `on delete restrict`.
- Functions:
  - `create_debt_account(name, type, opening_debt, currency, creditor, credit_limit, opened_on, terms…)`: creates the wallet, the profile and the first terms atomically.
  - `create_debt_repayment(...)`.
  - `reverse_debt_repayment(id, occurred_on)`.
  - `debt_overview(p_today)`: `L`, `P`, `I`, accrued, latest and next statement, status, overdue amount.
  - `debt_statement_status(wallet)`.
- Replace `wallets_guard_immutable` (final version).

**M11 `20261210000005_finance_reports_v2.sql`**
- Add the view `ledger_report_entries` (`security_invoker`). It classifies every row as `income | expense | interest_income | interest_expense | transfer | debt_payment`. A refund row or reversal row takes its original's class and counts negative.
- Drop and recreate `finance_summary`, adding `total_assets`, `total_liabilities`, `interest_income`, `interest_expense` and `debt_payments`. `spendable_balance` now excludes liability wallets (R7). `total_balance` keeps its meaning: net worth.
- `create or replace` `spending_by_category` and `daily_cash_flow` to net out reversal rows.

**M12 `20261210000006_scheduled_jobs.sql`**
- `scheduled_job_runs` (`job`, `started_at`, `finished_at`, `status`, `users_processed`, `users_failed`, `error_codes text[]`). RLS on, no grants.
- `run_interest_catch_up_all()`, revoked from everyone. It loops over users who have terms and runs each user in a `begin … exception` sub-block, so one failing user does not abort the run. A failed owner is stored in `finance_job_retries` (user id and time only) and is retried at the start of the next run, before the cursor sweep continues. The row is removed after a successful run.
- A **guarded** `do $$ … $$` block: if `pg_available_extensions` has `pg_cron`, create the extension and run `cron.schedule('interest-catch-up', '5 * * * *', 'select public.run_interest_catch_up_all()')`. The job runs hourly, so every timezone's midnight is covered. In PGlite the block is a no-op.

**Backward compatibility.**
- Every new column is nullable, and every existing row stays valid.
- An existing `credit_card` wallet has no terms, so it earns or charges nothing until it is set up.
- Report totals do not change, except that `spendable_balance` now excludes `credit_card` wallets (R7, called out in the release notes).
- The function signatures of the existing RPCs do not change.
- **Rolling the app back is not export-safe.** "Export all data" reads the interest and debt tables (terms, postings, statements, repayments) and the CSV `source` column. If the app is rolled back to the merge base while the migrated database is kept, the old export still succeeds as JSON version 1 but omits those tables, so a copy that has the ledger rows without their terms, statements and allocations would be labelled complete. Roll back with a compatible export, or stop offering the old export, and take a full database dump first. The source data is not deleted and can be exported again by a compatible build.

## 11. Proposed API design (Server Actions → RPC; the existing convention, no REST)

Every action follows the existing pattern: `runAuthed(schema, formDataToObject(fd), ({client}, v) => service(client, v))`. Errors go through `mapDbError`. Authorization comes from `auth.uid()` in SQL plus RLS.

| Action (module) | RPC / query | Input (Zod) | Output | Errors |
|---|---|---|---|---|
| `setInterestTermsAction` (interest) | `set_interest_terms` | walletId, side, enabled, effectiveFrom (isoDate), rate (`rateInputSchema`: percent 0–100, ≤4 dp, comma or dot), ratePeriod, balanceMethod or compounding, postingFrequency, grace, statementDay, dueDay, minPct | ok | invalid, not_found, period_closed, archived |
| `reopenInterestAction` (interest) | `reopen_interest_from` | walletId, fromDate | ok | not_found, invalid |
| `catchUpInterest` (service, called in finance pages before reads) | `catch_up_interest` | none | `true` only when the RPC succeeded and nothing is still pending (errors are not logged with amounts or shown to the user); `catchUpDebts` behaves the same | — |
| `listInterestTerms`, `listInterestPostings`, `previewInterest` (services) | select + `preview_interest` | walletId, page | rows | not_found |
| `createDebtAction` (debt) | `create_debt_account` | name, type (credit_card or pay_later), openingDebt (≥ 0), creditor?, creditLimit?, openedOn, terms… | id | invalid, conflict |
| `updateDebtAction` | update `debt_accounts` and `wallets` metadata | id, name, creditor, creditLimit, description | ok | not_found |
| `setDebtTermsAction` | `set_interest_terms` (side charge) | as above | ok | period_closed, invalid |
| `archiveDebtAction` / `restoreDebtAction` | wallet `archived_at` (guarded by trigger) | id | ok | `debt_outstanding` |
| `createRepaymentAction` | `create_debt_repayment` | sourceWalletId, debtWalletId, amount (money), principal and interest (`nonNegativeMoneySchema`), occurredOn, note?, idempotencyKey. A refine checks the sum. | id | allocation_mismatch, principal_exceeds, interest_exceeds, overpayment, insufficient_funds, invalid_source, not_liability, period_closed, cross_currency |
| `reverseRepaymentAction` | `reverse_debt_repayment` | id, occurredOn? | id | not_found, conflict (already reversed), period_closed |
| `listDebts`, `getDebt`, `listStatements`, `listRepayments` (services) | `debt_overview`, selects | today, walletId | typed rows | — |

**New `ErrorCode` values** (`src/lib/validation/result.ts` and both message files): `period_closed`, `allocation_mismatch`, `principal_exceeds`, `interest_exceeds`, `overpayment`, `insufficient_funds`, `invalid_source`, `not_liability`, `debt_outstanding`. They are mapped with the same regex-on-23514 approach `mapDbError` already uses. Keep the SQL messages stable, and give each its own unit test case.

**Exports.**
- `src/app/api/v1/export/route.ts` `TABLES` adds `interest_terms`, `interest_postings`, `debt_accounts`, `debt_statements` and `debt_repayments`.
- The CSV export (`transactions/export/route.ts`) adds a `source` column (`interest`, `repayment`, `reversal`, `transfer`, `refund` or empty) and keeps `toCsv` formula neutralisation.

## 12. Frontend impact (reuse `ActionForm`, `FormDialog`, `Field`, `MoneyInput`, `NativeSelect`, `StatCard`, `EmptyState`, `ConfirmAction`, `PageHeader`, `Money`)

- **Navigation.** `src/components/layouts/nav-items.ts`: add `debts` (`/debts`) to the finance group. `MOBILE_TABS` stays as it is, because `bottom-tabs.tsx` hard-codes `grid-cols-4`. Add the i18n key `nav.debts`.
- **Wallets.**
  - `WALLET_TYPES` in `src/modules/wallet/schemas/wallet.ts` and `WalletType` in `src/types/database.ts` gain `pay_later`, with labels `wallets.types.pay_later`.
  - `WalletForm` points the liability types at the Debts page instead of creating them here, because a debt needs terms.
  - `WalletCard` shows, for interest-eligible wallets: the rate, accrued-to-date and "Interest settings".
  - New page `src/app/[locale]/(dashboard)/wallets/[walletId]/page.tsx` (`PageProps<'/[locale]/wallets/[walletId]'>`, async params): the terms history, the postings list (period, method, rate, amount, status) and "Recalculate from…" (`ConfirmAction`).
- **New `src/modules/interest/`.** `schemas/terms.ts`, `services/interest-service.ts`, `actions.ts`, `components/interest-terms-form.tsx`, `components/interest-posting-list.tsx` and `utils/rate.ts`. Debt pages reuse these components.
- **New `src/modules/debt/`.**
  - `schemas/debt.ts`, `schemas/repayment.ts`, `services/debt-service.ts` and `actions.ts`.
  - Components: `debt-card.tsx`, `debt-form.tsx`, `repayment-form.tsx`, `statement-list.tsx`, `repayment-list.tsx` and `upcoming-payments.tsx`.
  - `utils/allocation.ts`: a pure function returning remaining principal and interest plus a validation state, for real-time feedback.
- **Pages.**
  - `debts/page.tsx`: summary `StatCard`s (total debt, principal, charged interest, accrued, overdue), the debt cards and "Record repayment".
  - `debts/[walletId]/page.tsx`: the overview, terms, statements with status badges and overdue indicator, repayments with Reverse, and interest postings.
- **Repayment form.**
  - Selects for the source wallet (eligible types only, `e_wallet` listed first) and the debt.
  - `MoneyInput` for the amount, principal and interest. The interest field may be 0, so `MoneyInput required={false}` is paired with `nonNegativeMoneySchema`.
  - Shows outstanding P and I and the remainder after the payment.
  - Shows a live mismatch warning and disables submit when the allocation is invalid.
  - `ActionForm idempotent`. The server is authoritative.
- **Transactions list** (`transaction-list.tsx`).
  - Badges for interest, repayment and reversal rows.
  - Hide edit and delete for system rows.
  - Map the `period_closed` error to a toast that links to "Recalculate".
- **Dashboard** (`src/app/[locale]/(dashboard)/page.tsx`).
  - Relabel "Total balance" as "Net worth" (R7).
  - Add Assets and Liabilities `StatCard`s.
  - Add an `UpcomingDebtPayments` panel (next 3 due and overdue).
  - Call `catchUpInterest` before the reads.
- **Insights.** Interest income and interest expense lines, and debt payments in the range, in `FinancePanels`/`analytics-service.ts`.
- **Notifications** (`src/modules/profile/services/notification-service.ts`). New kinds `debt_due_soon` (due in ≤ 3 days and not paid) and `debt_overdue`.
- **Messages.** Every new key goes into both `messages/en.json` and `messages/vi.json`. A parity test already enforces this.
- **No redesign** of unrelated screens.

## 13. Scheduled job architecture

| Operation | Trigger | Period processed | Idempotency | Failure and retry |
|---|---|---|---|---|
| Daily or monthly interest posting (asset side) | pg_cron hourly; `catch_up_interest()` on finance page load | Every completed unposted period up to today − 1 in the user's timezone | Partial unique `(wallet, period_start)`, wallet `FOR UPDATE` and an advisory lock. A zero or waived period still gets a marker row. | Each user runs in a sub-transaction. A failure rolls back that user only. The failed owner is queued in `finance_job_retries` and retried first on the next hourly run, and a missed run (for example while the project is paused) is caught up. |
| Debt interest capitalisation | same | Daily or cycle periods | same | same |
| Statement generation and schedule update | same, before the cycle's settlement | Every `statement_date ≤ today − 1` | Partial unique `(wallet, statement_date)` | same |
| Overdue detection | **Derived on read**, no job | — | — | — |

- **Time zone.** Every period is a local `date`. Today = `(now() at time zone user_preferences.timezone)::date`. pg_cron runs in UTC, and the hourly schedule makes it independent of timezone.
- **Logging.** `scheduled_job_runs` stores counts and SQLSTATE codes only, with no amounts and no user data (`AGENTS.md`: no financial details in logs).
- **Monitoring.**
  - A SQL check: the last successful run is < 2 h old and `users_failed = 0`. Document it in `docs/deployment/SUPABASE.md`.
  - In the UI, each wallet shows "Interest posted through <date>", so a stalled job is visible.
- **Infrastructure change.** Enable pg_cron on the hosted project. It is free on Supabase, and the migration enables it when the extension is available. There is no Vercel cron, no secret and no service-role key.
- **Free-tier pause.** The hourly job also counts as activity. Note this in `docs/FREE_TIER_LIMITATIONS.md`, but do not count on it as a keep-alive.

## 14. Detailed implementation roadmap

The format for each task is: ID | area | description → files | DB | dependencies | size | risk | acceptance / tests. The phases are reordered from the brief, so that the risky SQL lands first and each phase can be shipped on its own.

### Phase 0: Decisions and docs (sequential, first)
- **T0.1** Docs.
  - Description: write ADR `docs/adr/0004-append-only-interest-and-debt.md`. Update `docs/database/FINANCIAL_MODEL.md` with the rules in §7–9, plus `SCHEMA.md`, `ERD.md` and `docs/PRODUCT_REQUIREMENTS.md`.
  - Dependencies: owner answers on R1–R8 and §17.
  - Size: S. Acceptance: the docs match this plan.

### Phase 1: Ledger and wallet foundation (DB)
- **T1.1** DB, M7.
  - Description: `pay_later` type, interest categories (backfill and seed), block transfers into liability wallets.
  - Files: new migration, `src/types/database.ts`, `src/modules/wallet/schemas/wallet.ts`, both message files.
  - Size: M. Risk: the backfill for existing users. The insert must be idempotent (`on conflict do nothing`).
  - Tests (`tests/integration/finance.test.ts`): a new user gets 14 categories, an existing user gets the two new ones, a transfer into a credit card is rejected, and a transfer out is allowed.
- **T1.2** DB, M8.
  - Description: tables `interest_terms` and `interest_postings`, the new `transactions` columns and constraints, `assert_interest_period_open`, and the replacements of the five ledger functions.
  - Dependencies: T1.1. Size: L.
  - Risk: replacing the existing functions must keep their behaviour. The existing tests must pass unchanged.
  - Tests: system rows reject update and delete; the guard blocks changes dated ≤ the closed-through date and allows later ones; all existing finance tests stay green.
- **T1.3** Backend.
  - Description: new error codes.
  - Files: `src/lib/validation/result.ts`, `result.test.ts`, messages.
  - Dependencies: T1.2. Size: S.

### Phase 2: Interest engine (financial domain, read-only)
- **T2.1** DB, M9 part 1.
  - Description: `interest_daily_rate`, `wallet_daily_bases`, `terms_on`, `compute_interest_period`, `preview_interest`.
  - Dependencies: T1.2. Size: L.
  - Risk: performance of the window sum over long ranges. Cap a single call at 400 days and loop in catch-up.
  - Tests: new `tests/integration/interest.test.ts` with E1–E3, E5, E6 and E11 computed (not posted), exact to 6 decimal places.

### Phase 3: Asset-wallet interest end to end
- **T3.1** DB, M9 part 2.
  - Description: `post_interest_period`, `catch_up_wallet_interest`, `catch_up_interest`, `set_interest_terms`, `reopen_interest_from`.
  - Dependencies: T2.1. Size: XL.
  - Risk: idempotency and the order of carries.
  - Tests:
    - Postings for E1–E6, including the E4 daily carry.
    - Calling catch-up twice gives the same result.
    - The balance increases by exactly the posted amount.
    - A ledger row is created only when amount > 0.
    - A terms change does not alter earlier postings.
    - `effective_from` ≤ the closed-through date is rejected.
    - Reopen creates reversals and reposts, and the history count grows.
- **T3.2** Backend, `src/modules/interest/{schemas,services,actions}`.
  - Description: `rateInputSchema` and `nonNegativeMoneySchema` in `src/lib/validation/common.ts`.
  - Dependencies: T3.1. Size: M.
  - Tests: schema unit tests (comma vs dot decimals, bounds, empty input).
- **T3.3** Frontend.
  - Description: the interest terms form, the posting list, the `/wallets/[walletId]` page, `WalletCard` additions, and `catchUpInterest` wired into the finance pages.
  - Dependencies: T3.2. Size: L.
  - Parallel: can run alongside T4.x once T3.2's types are fixed.

### Phase 4: Debt domain and statements
- **T4.1** DB, M10 part 1.
  - Description: `debt_accounts`, `debt_statements`, `create_debt_account`, liability support in catch-up (simple and compound, grace, statements), `debt_overview`, and the final wallet guard trigger.
  - Dependencies: T3.1. Size: XL.
  - Risk: grace timing and clamping of the statement and due days.
  - Tests (new `tests/integration/debt.test.ts`):
    - E7–E10.
    - Due day 31 in February (2027 and leap year 2028) and in April.
    - Statements are idempotent.
    - P, I and L are tracked correctly.
    - Archiving a debt with an outstanding balance is rejected.
    - The type cannot change once terms exist.
- **T4.2** Backend.
  - Description: `src/modules/debt/{schemas,services,actions}` (create, update, set terms, archive and restore).
  - Dependencies: T4.1. Size: M.

### Phase 5: Repayment
- **T5.1** DB, M10 part 2.
  - Description: `debt_repayments`, `create_debt_repayment`, `reverse_debt_repayment`, and the FK on the transfer legs.
  - Dependencies: T4.1. Size: L.
  - Risk: lock ordering, and checking the balance under the lock.
  - Tests:
    - Principal-only, interest-only, combined, partial and full repayments.
    - Mismatch, overpayment, principal or interest over the outstanding amount, insufficient funds, a savings source and a liability source are each rejected.
    - An idempotent replay returns the same id.
    - A failure part-way leaves no header and no legs (rollback).
    - A reversal restores both buckets and both balances, and a double reversal is rejected.
    - Statement status moves from unpaid to partially paid to paid, and from overdue on a date after the due date.
    - Several repayments in one cycle are added together.
- **T5.2** Backend.
  - Description: repayment actions and services, and `utils/allocation.ts` with unit tests.
  - Dependencies: T5.1. Size: M.

### Phase 6: Reports (can run in parallel with Phase 7 UI work once T5.1 is merged)
- **T6.1** DB, M11.
  - Description: the `ledger_report_entries` view and the v2 versions of `finance_summary`, `spending_by_category` and `daily_cash_flow`.
  - Dependencies: T5.1. Size: L.
  - Risk: report regressions.
  - Tests:
    - Every existing report test passes unchanged, except the documented `spendable` change for credit-card wallets.
    - Interest income is counted once.
    - Interest expense is counted at the charge only. A repayment changes neither income nor expense, and `debt_payments` equals the repayment amount.
    - A reversal row nets against its original class.
    - Assets − liabilities = total balance.
- **T6.2** Backend.
  - Description: `analytics-service.ts` maps the new columns and types; notification kinds; exports.
  - Dependencies: T6.1. Size: M.

### Phase 7: Frontend
- **T7.1** Debts list and detail pages, debt form and terms form. Dependencies: T4.2. Size: L.
- **T7.2** Repayment form with live allocation; repayment list with Reverse. Dependencies: T5.2. Size: L.
- **T7.3** Dashboard (Net worth, Assets, Liabilities, Upcoming payments), Insights interest lines, notifications UI and transaction-list badges. Dependencies: T6.2. Size: M.
- **T7.4** Nav entry and i18n parity across every new key. Size: S.

T7.1 and T7.2 can be built in parallel with T6.x.

### Phase 8: Scheduling (infra)
- **T8.1** DB, M12.
  - Description: `scheduled_job_runs`, `run_interest_catch_up_all`, and the guarded pg_cron block.
  - Docs: `docs/deployment/SUPABASE.md` (enable pg_cron, monitoring query) and `FREE_TIER_LIMITATIONS.md`.
  - Dependencies: T4.1. Size: M.
  - Risk: the hosted extension is not enabled; in that case catch-up on page load still keeps balances correct.
  - Tests: a PGlite test calls `run_interest_catch_up_all()` directly. It checks that the result is the same when run twice, and that one user with broken terms does not block another user.

### Phase 9: Regression, E2E and release
- **T9.1** E2E.
  - Description: new `tests/e2e/debt.spec.ts`, using `skipWithoutLocalAccount` and `signIn` from `tests/e2e/support/auth.ts`. Flow: create a card with a past opening date, an opening debt and a rate, open `/debts` (which triggers catch-up), see the interest charge, record a split repayment, and check balances and status. Add an interest-terms journey to `journey.spec.ts`.
  - Size: M.
- **T9.2** Verification. Run `pnpm lint`, `typecheck`, `test`, `build`, `test:e2e`, and `db:reset` on local Supabase. Run `pnpm db:types` and diff the output against `src/types/database.ts`. Update `CONTINUITY.md`.

**Must be sequential:** T1.1 → T1.2 → T2.1 → T3.1 → T4.1 → T5.1 → T6.1. The migration order is fixed.
**Can run in parallel:** UI tasks once the services they need have landed; T8.1 alongside T5 and T6; docs at any point.

## 15. Testing strategy

- **Engine and posting.** PGlite integration tests (`tests/integration/interest.test.ts` and `debt.test.ts`) use fixtures E1–E11 with the exact amounts in §8. Helpers are reused from `tests/integration/support/db.ts` (`createDatabase`, `createUser`, `asUser`) and the local `wallet`, `balance` and `addTx` patterns in `finance.test.ts`. Today is passed explicitly through internal functions (`catch_up_wallet_interest(user, wallet, today)`), so tests are deterministic. The public RPC computes today itself and is tested once with the default timezone.
- **Coverage matrix.**
  - Rates and methods: monthly vs annual rate, daily vs period-end balance, simple vs compound.
  - Frequencies and dates: daily vs monthly posting, leap year (Feb 2028), month end (day 31 clamped to 28, 29 or 30), a mid-period rate change.
  - Money and postings: rounding and carry, zero or negative balance, a duplicate run, reopen and repost.
  - Debt behaviour: grace, statements, every repayment case in §9, reversal.
  - Guards: the closed-period guard on each of the five legacy ledger functions, and the wallet guard trigger.
  - Isolation: cross-user RLS on every new table, using the existing pattern of Bob unable to read Alice's data.
- **Unit tests (Vitest, colocated).** `utils/allocation.test.ts`, `utils/rate.test.ts`, the schema tests (`terms`, `debt`, `repayment`, common `rateInputSchema` and `nonNegativeMoneySchema`), `result.test.ts` for the new error codes, and `notification-service.test.ts` for the new kinds.
- **Concurrency.** PGlite allows only one connection, so the concurrency guarantees rely on `FOR UPDATE` and advisory locks. Write a manual or scripted check against local Supabase (`pnpm db:start`): two parallel `create_debt_repayment` calls that together exceed `P + I`. Exactly one must succeed. Record the result in `CONTINUITY.md`, and do **not** add a root `check_*.ts` script.
- **E2E.** T9.1, on both the desktop and mobile projects.
- **Regression.** Every existing test passes unchanged. The only intended change in report output is `spendable_balance` for credit-card wallets, which gets a new assertion.

## 16. Risks and technical decisions

| Risk / decision | Mitigation |
|---|---|
| Replacing 5 existing ledger functions | Keep their signatures. Run the existing integration suite unchanged as the gate. |
| Accrued interest is computed on every read | Catch-up is a no-op when nothing is due. The preview is capped at one period. Add an index on `(wallet_id, occurred_on)`. |
| A back-dated edit hits a closed period (UX friction) | An explicit "Recalculate from date" action (R6). The error message names the date. |
| pg_cron is not enabled on the hosted project | Catch-up on page load is enough for the balances to be correct when viewed. The job only keeps the dates current. |
| Changing `spendable_balance` and the "Total balance" label | Called out in the release notes and covered by a test. |
| Legacy transfers into credit-card wallets | Left untouched. They count as principal reduction, not as repayments (no allocation record). Documented. |
| No decimal library in TS | TypeScript never does interest arithmetic. Rates travel as strings, and SQL `numeric` does the maths. |
| Hand-written `database.ts` drifting from the schema | T9.2 diffs it against `pnpm db:types`. |

## 17. Unresolved business questions (defaults used in this plan)

1. R1: the current-balance snapshot is the **closing balance of the last day of the period**. The alternatives are the opening balance or the minimum balance.
2. R2: posting date = **period end + 1**. Monthly interest therefore appears in the following month's reports.
3. R3: **half-up** rounding with a carried remainder. The alternative is truncation, which banks often use for interest they pay.
4. R4: can a repayment allocate to accrued interest that has not been charged yet? The default is **no**.
5. R5: amount due = full statement balance unless a **minimum %** is configured. Are late fees and annual fees needed? The default: record them as normal expenses.
6. R6: the closed-period guard plus explicit recalculation, rather than silently re-posting.
7. R7: spendable excludes liability wallets, and "Total balance" becomes "Net worth".
8. Effective annual rate (APY) input, and the separate cash-advance rate. Neither is supported in v1.
9. Pay-later installment plans (fixed installments or fees). Not modelled in v1. Pay-later behaves like a card.
10. Tax on interest income. Not modelled.
11. Is the statement day required? The default when unset is the last day of the month (calendar cycle).

## 18. Recommended implementation order

1. **T0.1**.
2. **T1.1 → T1.2 → T1.3**.
3. **T2.1**.
4. **T3.1 → T3.2 → T3.3**. This is the first slice a user can see: asset interest.
5. **T4.1 → T4.2 → T7.1**: debts.
6. **T5.1 → T5.2 → T7.2**: repayment.
7. **T6.1 → T6.2 → T7.3**: reports.
8. **T8.1**: scheduling.
9. **T7.4, T9.1, T9.2**.

Each step ends with `pnpm lint && pnpm typecheck && pnpm test && pnpm build` green and `CONTINUITY.md` updated.

## Verification (for the implementer)

- **Per phase:** `pnpm lint`, `pnpm typecheck`, `pnpm test` (unit and PGlite integration, which applies every migration in order) and `pnpm build`.
- **Before release:**
  - Run `pnpm db:start && pnpm db:reset` against local Supabase to apply the migrations with pg_cron available.
  - Run `pnpm db:types` and diff the output.
  - Run `pnpm test:e2e` against `next start`, on desktop and mobile.
  - Do a manual pass: create a debt account with a past opening date, an opening debt and a rate → `/debts` shows the interest charge → record a purchase dated today as a separate step → split repayment → dashboard Net worth, Assets and Liabilities reconcile with the sum of wallet balances.
  - Run the concurrency check from §15.
