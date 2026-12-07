import { describe, expect, it } from "vitest";
import { clampPercent, formatMoney, parseMoneyInput } from "./money";

describe("formatMoney", () => {
  it("formats VND in Vietnamese", () => {
    expect(formatMoney(1500000, "vi").replace(/\s/g, " ")).toBe("1.500.000 ₫");
  });
  it("formats VND in English", () => {
    expect(formatMoney(1500000, "en")).toBe("VND 1,500,000");
  });
  it("formats negative amounts", () => {
    expect(formatMoney(-2000, "en")).toBe("VND -2,000");
  });
});

describe("parseMoneyInput", () => {
  it.each([
    ["1.500.000", 1500000],
    ["1,500,000", 1500000],
    ["1500000", 1500000],
    [" 25 000 ", 25000],
  ])("parses %s", (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });
  it.each(["", "abc", "-5", "0", "12.5e3", "9007199254740993"])("rejects %j", (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });
});

describe("clampPercent", () => {
  it("clamps and rounds", () => {
    expect(clampPercent(133.4)).toBe(100);
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(42.6)).toBe(43);
    expect(clampPercent(Number.NaN)).toBe(0);
  });
});
