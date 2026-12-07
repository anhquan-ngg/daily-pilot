# Entity-relationship diagram

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  PROFILES ||--|| USER_PREFERENCES : "user_id"
  PROFILES ||--o{ WALLETS : owns
  PROFILES ||--o{ CATEGORIES : owns
  PROFILES ||--o{ TRANSACTIONS : owns
  PROFILES ||--o{ TRANSFERS : owns
  PROFILES ||--o{ PROJECTS : owns
  PROFILES ||--o{ TASKS : owns
  PROFILES ||--o{ CALENDAR_EVENTS : owns
  PROFILES ||--o{ TIME_ENTRIES : owns

  WALLETS ||--o{ TRANSACTIONS : "wallet_id"
  CATEGORIES ||--o{ TRANSACTIONS : "category_id"
  TRANSFERS ||--|{ TRANSACTIONS : "two legs"
  TRANSACTIONS ||--o{ TRANSACTIONS : "refund_of_id"
  WALLETS ||--o{ TRANSFERS : "from / to"

  PROJECTS ||--o{ TASKS : contains
  TASKS ||--o{ CALENDAR_EVENTS : "task_id (set null)"
  TASKS ||--o{ TIME_ENTRIES : "task_id (set null)"
  PROJECTS ||--o{ TIME_ENTRIES : "project_id (set null)"

  WALLETS {
    uuid id PK
    uuid user_id FK
    text type
    char currency
    bigint opening_balance
    timestamptz archived_at
  }
  TRANSACTIONS {
    uuid id PK
    uuid user_id FK
    uuid wallet_id FK
    text type "income|expense|transfer_in|transfer_out"
    bigint amount
    bigint signed_amount "generated"
    date occurred_on
    uuid transfer_id FK
    uuid refund_of_id FK
    text idempotency_key
  }
  TIME_ENTRIES {
    uuid id PK
    timestamptz started_at
    timestamptz ended_at "null = running"
  }
```

`allowed_emails` is standalone (no foreign keys) and not readable by clients.

Planned tables (not yet migrated): `budgets`, `debts`, `debt_payments`, `saving_goals`, `saving_contributions`,
`recurring_transactions(_occurrences)`, `labels`, `focus_sessions`, `habits`, `habit_logs`, `goals`, `notifications`,
`notification_preferences`, `integration_accounts`, `integration_sync_states`, `scheduled_job_runs`.