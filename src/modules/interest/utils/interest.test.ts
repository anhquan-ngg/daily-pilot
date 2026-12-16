import { describe, expect, it } from "vitest";
import type { InterestPostingRow, InterestTermsRow } from "@/types/database";
import { buildPostingHistory, currentTerms, formatRate, isInterestEligible } from "./interest";

function terms(effective_from: string): InterestTermsRow {
  return {
    id: effective_from,
    user_id: "u",
    wallet_id: "w",
    effective_from,
    enabled: true,
    rate: 1,
    rate_period: "annual",
    balance_method: "daily_balance",
    posting_frequency: "monthly",
    created_at: "2026-01-01T00:00:00Z",
  };
}

function posting(
  id: string,
  period_end: string,
  reversal_of_id: string | null = null,
  created = "2026-12-01T00:00:00Z",
): InterestPostingRow {
  return {
    id,
    user_id: "u",
    wallet_id: "w",
    period_start: period_end,
    period_end,
    posted_on: period_end,
    amount: 10,
    calculation: [],
    numerator: 0,
    carry_in: 0,
    carry_out: 0,
    reversal_of_id,
    created_at: created,
  };
}

describe("isInterestEligible", () => {
  it("allows VND bank, e-wallet and savings only", () => {
    expect(isInterestEligible({ type: "bank", currency: "VND" })).toBe(true);
    expect(isInterestEligible({ type: "savings", currency: "VND" })).toBe(true);
    expect(isInterestEligible({ type: "e_wallet", currency: "VND" })).toBe(true);
    expect(isInterestEligible({ type: "cash", currency: "VND" })).toBe(false);
    expect(isInterestEligible({ type: "pay_later", currency: "VND" })).toBe(false);
    expect(isInterestEligible({ type: "bank", currency: "USD" })).toBe(false);
  });
});

describe("currentTerms", () => {
  it("picks the newest version in force, else the earliest scheduled one", () => {
    const list = [terms("2026-03-01"), terms("2026-01-01"), terms("2026-06-01")];
    expect(currentTerms(list, "2026-04-15")?.effective_from).toBe("2026-03-01");
    expect(currentTerms(list, "2025-12-31")?.effective_from).toBe("2026-01-01");
    expect(currentTerms([], "2026-04-15")).toBeNull();
  });
});

describe("buildPostingHistory", () => {
  it("flags reversed postings and reversal rows, newest period first", () => {
    const history = buildPostingHistory([
      posting("a", "2026-10-31"),
      posting("b", "2026-11-30"),
      posting("rb", "2026-11-30", "b", "2026-12-02T00:00:00Z"),
    ]);
    expect(history.map((entry) => [entry.posting.id, entry.kind, entry.reversed])).toEqual([
      ["b", "posting", true],
      ["rb", "reversal", false],
      ["a", "posting", false],
    ]);
  });
});

describe("formatRate", () => {
  it("drops trailing zeros", () => {
    expect(formatRate(5.5)).toBe("5.5");
    expect(formatRate(0.123456)).toBe("0.123456");
    expect(formatRate(3)).toBe("3");
  });
});
