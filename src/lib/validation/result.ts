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
  | "period_closed"
  | "system_row"
  | "interest_locked"
  | "allocation_mismatch"
  | "principal_exceeds"
  | "overpayment"
  | "interest_exceeds"
  | "insufficient_funds"
  | "invalid_debt_source"
  | "debt_outstanding"
  | "debt_date"
  | "debt_operation"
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
      if (/repayment allocation mismatch/i.test(message)) return "allocation_mismatch";
      if (/repayment exceeds total outstanding debt/i.test(message)) return "overpayment";
      if (/principal exceeds outstanding principal/i.test(message)) return "principal_exceeds";
      if (/interest exceeds charged interest/i.test(message)) return "interest_exceeds";
      if (/insufficient funds/i.test(message)) return "insufficient_funds";
      if (/repayment source not allowed/i.test(message)) return "invalid_debt_source";
      if (/debt wallet cannot be archived/i.test(message)) return "debt_outstanding";
      if (/must be dated today/i.test(message)) return "debt_date";
      if (/debt wallets accept only|wallet is not a debt account|debt refunds must use/i.test(message))
        return "debt_operation";
      if (/repayment already reversed/i.test(message)) return "conflict";
      if (/interest period closed/i.test(message)) return "period_closed";
      if (/system transaction/i.test(message)) return "system_row";
      if (/after interest is configured|interest wallet cannot be archived/i.test(message)) return "interest_locked";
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
