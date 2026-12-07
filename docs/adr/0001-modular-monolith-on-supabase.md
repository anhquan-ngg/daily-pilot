# ADR 0001: Modular monolith on Next.js + Supabase

- **Status:** accepted
- **Context:** one developer, $0 budget, no always-on server, personal data that must be protected.
- **Decision:** a single Next.js app with feature modules; Supabase provides Postgres, Auth and RLS. No ORM, no separate backend.
- **Consequences:** fewer moving parts and free hosting; business invariants live in Postgres so they hold regardless of caller.
  The trade-off is SQL-heavy logic that needs real-database tests (see ADR 0003).