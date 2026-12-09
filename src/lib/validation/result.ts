export type ErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "invalid"
  | "conflict"
  | "stale"
  | "in_use"
  | "archived"
  | "refund_exceeds"
  | "cross_currency"
  | "timer_running"
  | "no_timer"
  | "unknown";

export type ActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; code: ErrorCode; fieldErrors?: Record<string, string[]> };

export function ok(): ActionResult;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function fail(code: ErrorCode, fieldErrors?: Record<string, string[]>): ActionResult<never> {
  return { ok: false, code, fieldErrors };
}

type DbError = { code?: string; message?: string } | null | undefined;

/**
 * Maps a Postgres/PostgREST error to a safe, translatable code.
 * Raw database messages are never forwarded to the client.
 */
export function mapDbError(error: NonNullable<DbError>): ErrorCode {
  const message = error.message ?? "";
  switch (error.code) {
    case "28000":
      return "unauthenticated";
    case "42501":
      return "forbidden";
    case "P0002":
      return "not_found";
    case "23503":
      return "in_use";
    case "23505":
      return "conflict";
    case "40001":
      return "stale";
    case "23514":
    case "22023":
    case "23502":
      if (/archived/i.test(message)) return "archived";
      if (/exceeds|lower than the refunds/i.test(message)) return "refund_exceeds";
      if (/cross-currency/i.test(message)) return "cross_currency";
      return "invalid";
    default:
      return "unknown";
  }
}

export function flattenZodErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "_";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}
