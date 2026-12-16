import { describe, expect, it } from "vitest";
import { mapDbError } from "./result";

describe("mapDbError", () => {
  it.each([
    [{ code: "28000" }, "unauthenticated"],
    [{ code: "42501" }, "forbidden"],
    [{ code: "P0002" }, "not_found"],
    [{ code: "23503" }, "in_use"],
    [{ code: "23505" }, "conflict"],
    [{ code: "40001" }, "stale"],
    [{ code: "23514", message: "Wallet is archived" }, "archived"],
    [{ code: "23514", message: "Refund exceeds the original expense" }, "refund_exceeds"],
    [{ code: "23514", message: "Cross-currency transfers are not supported" }, "cross_currency"],
    [{ code: "23514", message: "Interest period closed" }, "period_closed"],
    [{ code: "23514", message: "System transaction cannot be changed" }, "system_row"],
    [{ code: "23514", message: "Interest wallet cannot be archived or restored" }, "interest_locked"],
    [
      { code: "23514", message: "Wallet type and opening balance cannot change after interest is configured" },
      "interest_locked",
    ],
    [{ code: "23514", message: "anything else" }, "invalid"],
    [{ code: "XX000", message: "internal detail" }, "unknown"],
  ])("maps %j to %s", (error, expected) => {
    expect(mapDbError(error)).toBe(expected);
  });
});
