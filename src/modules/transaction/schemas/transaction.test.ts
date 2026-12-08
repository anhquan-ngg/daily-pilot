import { describe, expect, it } from "vitest";
import { categoryFormSchema } from "./category";
import { transactionFormSchema, transferUpdateSchema } from "./transaction";

const UUID_1 = "11111111-1111-4111-8111-111111111111";
const UUID_2 = "22222222-2222-4222-8222-222222222222";
const UUID_3 = "33333333-3333-4333-8333-333333333333";

describe("transactionFormSchema with refundOfId", () => {
  it("allows income transactions with refundOfId", () => {
    const parsed = transactionFormSchema.safeParse({
      type: "income",
      walletId: UUID_1,
      amount: "50.000",
      occurredOn: "2026-12-08",
      refundOfId: UUID_2,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.refundOfId).toBe(UUID_2);
      expect(parsed.data.amount).toBe(50000);
    }
  });

  it("rejects expense transactions with refundOfId", () => {
    const parsed = transactionFormSchema.safeParse({
      type: "expense",
      walletId: UUID_1,
      amount: "50000",
      occurredOn: "2026-12-08",
      refundOfId: UUID_2,
    });
    expect(parsed.success).toBe(false);
  });
});

describe("transferUpdateSchema", () => {
  it("rejects updating a transfer to the same source and destination wallet", () => {
    const parsed = transferUpdateSchema.safeParse({
      id: UUID_3,
      fromWalletId: UUID_1,
      toWalletId: UUID_1,
      amount: "100.000",
      occurredOn: "2026-12-08",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("categoryFormSchema", () => {
  it("accepts valid custom categories and rejects invalid hex colors", () => {
    expect(categoryFormSchema.safeParse({ kind: "expense", name: "Coffee", color: "#f97316" }).success).toBe(true);
    expect(categoryFormSchema.safeParse({ kind: "expense", name: "Coffee", color: "red" }).success).toBe(false);
  });
});
