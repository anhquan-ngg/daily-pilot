# Financial model

## Core principle

`transactions` is the only record of money movement. A wallet balance is `opening_balance + sum(signed_amount)` where
`signed_amount` is positive for `income`/`transfer_in` and negative for `expense`/`transfer_out`. Nothing caches a balance.

## Entry types

| Situation | Representation | Counts as income | Counts as expense |
| --- | --- | --- | --- |
| Salary, gift | `income` | yes | no |
| Purchase | `expense` | no | yes |
| Move between own wallets | `transfer_out` + `transfer_in` (one `transfers` row) | no | no |
| Refund of a purchase | `income` with `refund_of_id` | no | reduces the original expense |
| Opening balance | `wallets.opening_balance` | no | no |

## Report definitions

- **Income** = sum of `income` rows without `refund_of_id` in the range.
- **Expense** = sum of `expense` rows - sum of refunds dated in the range.
- **Net cash flow** = income - expense.
- **Total balance** = sum of balances of non-archived wallets (all time, independent of the range).
- **Spendable balance** = total balance excluding wallets of type `savings` (non-archived, all time, independent of the range).
- **Spending by category** = expenses minus refunds attributed to the refunded expense's category; non-positive buckets are hidden.
- Ranges are inclusive local calendar dates (`occurred_on` is a `date`, so no timezone drift).

## Operations

| Operation | Function | Guarantees |
| --- | --- | --- |
| Create income/expense | `create_transaction` | Owner from `auth.uid()`; wallet/category ownership, kind match and archive checks; idempotent by key |
| Edit | `update_transaction` | Type and refund link immutable; cannot shrink below recorded refunds; transfer legs rejected |
| Delete | `delete_transaction` | Reversal = removal; blocked if refunds exist (FK `RESTRICT`); transfer legs rejected |
| Transfer | `create_transfer` / `update_transfer` / `delete_transfer` | Header + both legs in one transaction; same currency; wallets writable; idempotent by key |

## Concurrency and idempotency

- Replays of the same `idempotency_key` are serialized with `pg_advisory_xact_lock` and return the original id.
- Refunds lock the original expense row (`FOR UPDATE`) so concurrent refunds cannot exceed it.
- Unique index `(transfer_id, type)` guarantees exactly one `transfer_in` and one `transfer_out` per transfer.

## Deferred (Phase 4)

Budgets (refunds reduce the matching category budget; transfers and savings allocations are excluded), debts (principal vs interest vs
repayment, no double counting), savings goals (contributions are transfers to a savings wallet, not expenses), and recurring
transactions (unique `(recurring_id, scheduled_for)` occurrence rows for idempotent generation).

## Known limitation

Hard deletes leave no audit trail. A reversal-row model can be adopted later if auditability becomes a requirement (see ADR 0002).