import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase", "migrations");

// Minimal stand-in for the parts of Supabase the migrations depend on.
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export async function createDatabase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  }
  return db;
}

export async function allowEmail(db: PGlite, email: string): Promise<void> {
  await db.query("insert into public.allowed_emails (email) values ($1)", [email]);
}

export async function createUser(db: PGlite, email: string): Promise<string> {
  await allowEmail(db, email);
  const result = await db.query<{ id: string }>("insert into auth.users (email) values ($1) returning id", [email]);
  return result.rows[0].id;
}

type Row = Record<string, unknown>;

/**
 * Runs `fn` as the `authenticated` role with the given user as auth.uid(),
 * so RLS and grants apply exactly as they do through PostgREST.
 */
export async function asUser<T>(
  db: PGlite,
  userId: string,
  fn: (query: <R extends Row = Row>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec("set role authenticated");
  try {
    return await fn(async <R extends Row = Row>(sql: string, params: unknown[] = []) => {
      const result = await db.query<R>(sql, params);
      return result.rows;
    });
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

export async function asAnon<T>(
  db: PGlite,
  fn: (query: <R extends Row = Row>(sql: string, params?: unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> {
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  await db.exec("set role anon");
  try {
    return await fn(async <R extends Row = Row>(sql: string, params: unknown[] = []) => {
      const result = await db.query<R>(sql, params);
      return result.rows;
    });
  } finally {
    await db.exec("reset role");
  }
}
