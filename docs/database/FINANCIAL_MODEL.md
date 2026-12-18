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
| Opening balance or opening debt | `wallets.opening_balance` | no | no |
| Asset interest credited | `income` with `interest_posting_id` | yes | no |
| Interest charged on debt | `expense` with `debt_charge_id` | no | yes |
| Managed debt repayment or reversal | Two ledger legs linked through `debt_repayment_id`, not `transfer_id` | no | no |

## Report definitions

- **Income** = sum of `income` rows without `refund_of_id` in the range.
- **Expense** = sum of `expense` rows - sum of refunds dated in the range.
- **Net cash flow** = income - expense.
- **Net worth** = sum of balances of non-archived wallets (all time, independent of the range). Positive balances are assets; negative balances are liabilities. The existing RPC still calls this `total_balance`.
- **Spendable balance** excludes savings, credit cards and pay-later accounts. All-time balance also differs from the amount available for a repayment: the latter excludes future incoming funds and reserves for the lowest already-recorded future balance.
- **Interest income and expense** are subsets of income and expense respectively, not additional totals. **Debt payments** report repayment amounts net of reversals, separately from expenses. `net_cash_flow` retains the legacy income-minus-expense definition; it is not a cash-account movement statement when purchases are made on credit.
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

## Wallet interest and managed debt

- Bank, e-wallet and savings wallets in VND support effective-dated interest terms and daily or monthly credits. Daily balance uses each local day's closing balance; period-end balance uses the completed period's closing balance. Negative balances earn nothing. Rates use Actual/365 Fixed (monthly nominal rate × 12), whole VND half-up, and an exact carried fractional remainder. Postings normally appear the day after the period closes.
- A managed credit card or pay-later account represents purchases, not a loan disbursement. A debt's total is principal plus unpaid charged interest; accrued but uncharged interest is shown separately. Simple interest uses principal; compound interest includes charged interest. Daily and monthly charges use the same day-count and rounding rules. Statement dates clamp to month-end. Optional grace is monthly only and waives the cycle's interest if repayments cover the statement by its due date.
- Repayments are same-day only and may use an active VND wallet other than savings or a liability wallet. The user chooses the split; unpaid charged interest, outstanding principal, and available source balance cap the allocation. A reversal is a separate same-day record, never an edit or delete. See [ADR 0004](../adr/0004-append-only-interest-and-debt.md).
- Historical statements record payments within their own cycle; the current overdue amount is bounded by current liability and reflects subsequent repayments. A closed grace cycle is not re-evaluated after a later reversal.
- No legacy account conversion, minimum payments, automatic repayment, provider-specific fees, or public reopening/recalculation of settled periods. Credit limits are informational. Wallets with asset-interest terms cannot currently be archived. Ordinary non-system ledger rows still have no audit trail if edited or deleted.

## Deferred

Budgets, savings goals, and recurring transactions are not implemented.