# System Architecture

DailyPilot is a full-stack modular monolith: one Next.js (App Router) application talking directly to Supabase.

```
Browser -> proxy.ts (i18n + session refresh + auth gate)
        -> Server Component / Server Action / Route Handler
        -> module service (src/modules/<feature>/services)
        -> Supabase client (user-scoped, RLS applies)
        -> PostgreSQL (tables, constraints, SECURITY DEFINER functions)
```

## Layers

| Layer | Location | Rules |
| --- | --- | --- |
| Presentation | `src/app`, `src/components`, `src/modules/*/components` | No business rules or authorization here |
| Application | `src/modules/*/actions.ts`, `src/lib/auth/action.ts` | Authenticate, validate with Zod, call a service, map errors |
| Business logic | `src/lib/utils`, `src/modules/*/services` (pure functions) | Deterministic and unit-tested |
| Data access | `src/modules/*/services/*-service.ts` | Take a Supabase client as a parameter |
| Infrastructure | `src/lib/supabase`, `src/lib/api`, `supabase/` | Server-only where privileged |

A separate repository class per module was deliberately not added: Supabase's typed client already is the data-access
layer, and wrapping it again would be a placeholder abstraction. Services receive the client explicitly so they stay testable.

## Key decisions

- **Writes that must be atomic go through SQL functions** (`create_transfer`, `create_transaction`, `start_time_entry`, ...).
  Clients have no INSERT/UPDATE/DELETE grant on `transactions` and `transfers`.
- **Authorization is layered**: proxy redirect (UX only) -> `getCurrentUser()` verification with the Auth server ->
  RLS on every table -> ownership re-checks inside SECURITY DEFINER functions.
- **Server-side aggregation**: dashboards call SQL functions (`finance_summary`, `spending_by_category`, ...) so the
  browser never receives transaction histories.
- **No caching of private data**: `cacheComponents` is off, API responses send `Cache-Control: private, no-store`,
  and there is no service worker.
- **Locale routing** uses `/vi` and `/en` prefixes; detection is off so Vietnamese is the default.
- **Timers** persist `started_at`; the UI recomputes elapsed time from it on every tick.
- **Money** is `bigint` in Postgres and `number` in JavaScript, bounded to `Number.MAX_SAFE_INTEGER` by a CHECK constraint.

## Button sizing

Use the shared `Button` variants: `default` for labeled toolbar and page actions and `icon` for their square icon-only peers. Both are 32 px high; let translated labels determine width. Keep compact variants for dense controls such as pagination and dialog close buttons. In a mixed filter row, match the height of adjacent fields; the task filter preserves the native select's 40 px on small screens and 36 px at `md` and above.

## Request examples

- *Create expense*: form -> `createTransactionAction` -> Zod -> `create_transaction` RPC (idempotency key from the form) -> revalidate.
- *Dashboard*: Server Component -> `getFinanceOverview` -> three RPCs in parallel -> rendered charts.

## ADRs

See [docs/adr](../adr).