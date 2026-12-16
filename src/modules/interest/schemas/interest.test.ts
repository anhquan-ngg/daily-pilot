import { describe, expect, it } from "vitest";
import { interestTermsSchema } from "./interest";

const base = {
  walletId: "6f1d2c7e-3b4a-4c5d-8e9f-0a1b2c3d4e5f",
  effectiveFrom: "2026-12-01",
  rate: "5.5",
  ratePeriod: "annual",
  balanceMethod: "daily_balance",
  postingFrequency: "monthly",
};

describe("interestTermsSchema", () => {
  it("parses a valid payload and treats a missing checkbox as disabled", () => {
    const parsed = interestTermsSchema.parse(base);
    expect(parsed.rate).toBe(5.5);
    expect(parsed.enabled).toBe(false);
    expect(interestTermsSchema.parse({ ...base, enabled: "true" }).enabled).toBe(true);
  });

  it("accepts a decimal comma and the 0 and 100 bounds", () => {
    expect(interestTermsSchema.parse({ ...base, rate: "0,125" }).rate).toBe(0.125);
    expect(interestTermsSchema.parse({ ...base, rate: "0" }).rate).toBe(0);
    expect(interestTermsSchema.parse({ ...base, rate: "100" }).rate).toBe(100);
    expect(interestTermsSchema.parse({ ...base, rate: "1.123456" }).rate).toBe(1.123456);
  });

  it.each(["100.1", "-1", "1.1234567", "abc", "", "1e2", "1.", "1000"])("rejects rate %j", (rate) => {
    expect(interestTermsSchema.safeParse({ ...base, rate }).success).toBe(false);
  });

  it("rejects invalid dates, enums and wallet ids", () => {
    expect(interestTermsSchema.safeParse({ ...base, effectiveFrom: "2026-02-30" }).success).toBe(false);
    expect(interestTermsSchema.safeParse({ ...base, ratePeriod: "weekly" }).success).toBe(false);
    expect(interestTermsSchema.safeParse({ ...base, balanceMethod: "average" }).success).toBe(false);
    expect(interestTermsSchema.safeParse({ ...base, postingFrequency: "yearly" }).success).toBe(false);
    expect(interestTermsSchema.safeParse({ ...base, walletId: "nope" }).success).toBe(false);
    expect(interestTermsSchema.safeParse({ ...base, enabled: "false" }).success).toBe(false);
  });
});
