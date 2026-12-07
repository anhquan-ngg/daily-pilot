import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it("allows same-origin relative paths", () => {
    expect(safeRedirectPath("/vi/wallets?x=1")).toBe("/vi/wallets?x=1");
  });
  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "", null, undefined, "/a\nb"])(
    "rejects %j",
    (value) => {
      expect(safeRedirectPath(value, "/vi")).toBe("/vi");
    },
  );
});
