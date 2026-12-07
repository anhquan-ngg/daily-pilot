# ADR 0003: Run database tests on PGlite

- **Status:** accepted
- **Context:** the Supabase local stack needs Docker, which is heavy for CI and unavailable in some environments.
- **Decision:** integration tests apply every real migration to PGlite (in-process Postgres) with a stub of Supabase's `auth` schema
  and roles, then exercise RLS by switching role and `request.jwt.claim.sub`.
- **Consequences:** fast, hermetic and identical SQL. Not covered: PostgREST, GoTrue, real Supabase roles/extensions, true multi-connection
  concurrency (PGlite is single-connection; the idempotency test uses advisory locks inside one connection's transactions).
  Run `supabase db reset` against the real stack before releases.