import { describe, expect, it } from "vitest";
import { WALLET_TYPES, walletFilterSchema, walletFormSchema, walletUpdateSchema } from "./wallet";

describe("walletFilterSchema", () => {
  it("accepts each wallet type and optional archived flag", () => {
    for (const type of WALLET_TYPES) {
      const parsed = walletFilterSchema.safeParse({ type, archived: "1" });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.type).toBe(type);
        expect(parsed.data.archived).toBe("1");
      }
    }
  });

  it("rejects unknown wallet types", () => {
    expect(walletFilterSchema.safeParse({ type: "crypto" }).success).toBe(false);
  });
});

describe("pay-later wallets", () => {
  const id = "11111111-1111-4111-8111-111111111111";

  it("can be updated but not created through the wallet form", () => {
    expect(walletUpdateSchema.safeParse({ id, name: "Later", type: "pay_later" }).success).toBe(true);
    expect(walletFormSchema.safeParse({ name: "Later", type: "pay_later" }).success).toBe(false);
  });
});
