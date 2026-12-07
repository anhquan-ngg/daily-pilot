# DailyPilot - agent guide

Personal money-and-time manager (Next.js 16 App Router, TypeScript strict, Supabase Postgres/Auth/RLS, Tailwind 4 + shadcn/ui,
next-intl). Full-stack modular monolith, $0 infrastructure. Read [CONTINUITY.md](./CONTINUITY.md) first for current state.

## Architecture boundaries

- Flow: UI -> Server Action / Route Handler -> `modules/<feature>/services` -> Supabase client (RLS) -> Postgres.
- Business rules and authorization never live in React components. Atomic multi-row writes go through SQL functions.
- `src/modules/<feature>/{components,schemas,services,actions.ts,utils}`; shared UI in `src/components`; infrastructure in `src/lib`.
- Services take a Supabase client as a parameter. Do not add repository classes, ORMs, Redis, queues or a second backend.
- `proxy.ts` is UX-level gating only; every query must still be safe under RLS.
- Read `node_modules/next/dist/docs/` before using Next.js APIs (this is Next 16: `proxy.ts`, async `params`, `PageProps<'/route'>`).

## Coding conventions

- No `any`; avoid assertions. Validate all external input with Zod. Handle errors explicitly; map DB errors with `mapDbError`.
- No user-facing strings in components: add keys to **both** `messages/en.json` and `messages/vi.json` (a test enforces parity).
- Colors come from design tokens in `src/app/globals.css`; do not hardcode hex values in components.
- Money is whole VND as `number` (bounded by 2^53-1). Dates without time are `YYYY-MM-DD` strings; compute "today" with the user's timezone.
- Do not add comments that restate code. Do not leave TODO stubs in finished features.

## Database conventions

- Migrations only, in `supabase/migrations`, never edited after release (add a new file). `snake_case`, UUID keys, `timestamptz`/`date`.
- Every user-owned table: `user_id` -> `profiles(id)`, `unique (id, user_id)` and composite FKs for relations, RLS enabled,
  `revoke all` then explicit grants, indexes on RLS/join columns, explicit `ON DELETE`.
- `SECURITY DEFINER` functions: `set search_path = ''`, qualified names, revoke from `public`/`anon`, owner from `auth.uid()` only.
- Balances are derived from `transactions`; never add a cached balance without a measured need (see ADR 0002).
- Keep `src/types/database.ts` in sync with migrations.

## Security requirements

Never expose a service-role key to the browser or commit secrets. Do not log tokens or financial details. Never cache private data in a shared
cache. Redirect targets go through `safeRedirectPath`. Exports must neutralize CSV formulas. See [docs/SECURITY.md](./docs/SECURITY.md).

## Testing requirements

- Pure logic: unit tests next to the code. Database behaviour (constraints, RLS, functions): `tests/integration` on PGlite.
- Critical journeys: `tests/e2e` (Playwright). Do not weaken or delete tests to make them pass.
- Do not create ad-hoc `check_*.ts` scripts in the repo root.

## Commands

`pnpm lint` | `pnpm typecheck` | `pnpm test` | `pnpm test:e2e` | `pnpm build` | `pnpm db:reset` (Docker). Details: [LOCAL_SETUP](./docs/development/LOCAL_SETUP.md).

## Definition of done

Requirements met; authorization and DB integrity enforced; validation; loading/empty/error/success states; both languages; tests added and passing;
`lint`, `typecheck`, `test`, `build` pass; docs and CONTINUITY.md updated; limitations documented. Never claim a command passed unless you ran it.

## Prohibited

Destructive git operations, pushing/deploying without approval (CI deploys on push to `master`, so never push there unasked), enabling paid infrastructure, `dangerouslySetInnerHTML`, copying user data into logs,
inventing metrics, claiming offline support.
<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
