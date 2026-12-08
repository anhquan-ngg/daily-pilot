import { describe, expect, it } from "vitest";
import { WALLET_TYPES, walletFilterSchema } from "./wallet";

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
