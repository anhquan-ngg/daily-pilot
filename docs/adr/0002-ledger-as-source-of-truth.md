# ADR 0002: Immutable-semantics ledger, derived balances

- **Status:** accepted
- **Decision:** `transactions` is the only record of money movement. Wallet balances are derived (`wallet_balances` view), never cached.
  Transfers are one header plus two legs. Edits mutate the row; deletes remove it (balances are derived, so removal is the reversal).
- **Alternatives considered:** a balance column (fast but can drift under concurrency); append-only reversal rows (auditable but
  heavier to explain and query for a personal app).
- **Consequences:** correctness by construction. If a performance need appears, add a cache only after measuring.
  Audit history is not kept; revisit if needed.