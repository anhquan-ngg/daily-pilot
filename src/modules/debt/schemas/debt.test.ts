import { describe, expect, it } from "vitest";
import { createDebtSchema, repaymentSchema } from "./debt";

const repayment = {
  sourceWalletId: "e607de35-a2cc-4bc1-9b38-fe9580b4cf73",
  debtWalletId: "7f88ec48-7394-4b06-a2e3-0d36855dd63f",
  occurredOn: "2026-12-16",
  idempotencyKey: "376ba10d-bc6e-43d3-aa28-732cb1375287",
  amount: "200.000",
  principal: "180.000",
  interest: "20.000",
};

describe("debt forms", () => {
  it("preserves the manually entered split and accepts explicit zero", () => {
    expect(repaymentSchema.parse(repayment)).toMatchObject({ amount: 200_000, principal: 180_000, interest: 20_000 });
    expect(repaymentSchema.parse({ ...repayment, principal: "0", interest: "200.000" }).principal).toBe(0);
  });

  it.each([
    { principal: "-1" },
    { principal: "0" },
    { amount: "9007199254740992" },
    { interest: "" },
    { idempotencyKey: "" },
  ])("rejects invalid repayments with %j", (override) => {
    expect(repaymentSchema.safeParse({ ...repayment, ...override }).success).toBe(false);
  });

  it("accepts month end and a decimal-comma rate, and rejects daily grace", () => {
    const terms = {
      name: "Card",
      type: "credit_card",
      openingDebt: "0",
      openedOn: "2026-12-16",
      statementDay: "31",
      dueDay: "15",
      grace: "true",
      rate: "1,5",
      ratePeriod: "monthly",
      compounding: "simple",
      postingFrequency: "monthly",
    };
    expect(createDebtSchema.parse(terms)).toMatchObject({ statementDay: 31, rate: 1.5, grace: true });
    expect(createDebtSchema.safeParse({ ...terms, postingFrequency: "daily" }).success).toBe(false);
    expect(createDebtSchema.safeParse({ ...terms, dueDay: "32" }).success).toBe(false);
  });
});
