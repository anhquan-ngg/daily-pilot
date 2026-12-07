# Security

## Threat model (summary)

A personal finance/time app holding sensitive data on free infrastructure. The main risks are broken access control,
leaked credentials, and unauthorized sign-ups.

## Controls

| Area | Control | Where |
| --- | --- | --- |
| Registration | Email allowlist enforced by a `BEFORE INSERT` trigger on `auth.users`; empty list denies everyone | `20260101000001_identity.sql` |
| Authentication | Supabase Auth + Google OAuth; the user is verified with the Auth server (`getUser`), never trusted from the cookie | `src/lib/auth`, `src/lib/supabase/proxy.ts` |
| Route protection | `proxy.ts` redirects unauthenticated users (UX); data access is still enforced by RLS | `src/proxy.ts` |
| Authorization | RLS on every table, `user_id = (select auth.uid())`; composite FKs `(id, user_id)` prove same-owner relationships | all migrations |
| Least privilege | `REVOKE ALL` then explicit grants per table; `profiles.email` and ledger tables are not client-writable | all migrations |
| Ledger integrity | Writes only via `SECURITY DEFINER` functions that derive the owner from `auth.uid()` | `20260101000003_finance_functions.sql` |
| SECURITY DEFINER review | Every function sets `search_path = ''`, uses schema-qualified names, revokes `PUBLIC`/`anon`, grants `authenticated` only, never takes the owner as input | same |
| Open redirect | `safeRedirectPath` allows only same-origin relative paths | `src/lib/auth/redirect.ts` |
| CSRF | Server Actions use Next.js origin checks; `POST /auth/signout` verifies `Origin` | `src/app/auth/signout/route.ts` |
| Mass assignment | Zod schemas whitelist fields; actions never spread request bodies into queries | `src/modules/*/schemas` |
| Injection | Parameterized queries via Supabase; search terms are escaped before `ilike` filters | `escapeSearchTerm` |
| CSV injection | Cells beginning with `= + - @` are prefixed with `'` | `toCsv` |
| XSS | React escaping; no `dangerouslySetInnerHTML`; security headers set | `next.config.ts` |
| Error exposure | DB errors are mapped to codes; raw messages never reach the client | `mapDbError` |
| Caching | API responses `private, no-store`; no service worker; `cacheComponents` off | `src/lib/api/respond.ts` |
| Secrets | Only `NEXT_PUBLIC_*` values are used by the app; no service-role key exists in this codebase | `src/config/env.ts` |

## Not yet covered

- Rate limiting (relies on Supabase Auth limits and Vercel platform protections).
- Content-Security-Policy header (add with nonces in Phase 7).
- Scheduled-job authentication (`/api/cron/*` does not exist yet; use a secret header when added).
- Audit logging of financial edits.

## Operational guidance

- Keep `.env.local` out of version control (already ignored).
- Add emails with `insert into public.allowed_emails (email) values (lower('you@example.com'));` from the SQL editor.
- Rotate Google OAuth secrets in the Supabase dashboard if exposed.