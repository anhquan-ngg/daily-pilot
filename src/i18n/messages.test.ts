import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import vi from "../../messages/vi.json";

function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("translation parity", () => {
  it("has the same keys in en and vi", () => {
    expect(keys(vi).sort()).toEqual(keys(en).sort());
  });

  it("has no empty strings", () => {
    const empty = (obj: unknown): string[] =>
      typeof obj === "string" ? (obj.trim() === "" ? ["empty"] : []) : Object.values(obj as object).flatMap(empty);
    expect(empty(en)).toEqual([]);
    expect(empty(vi)).toEqual([]);
  });

  it("uses the same ICU placeholders in both languages", () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const flat = (obj: unknown, prefix = ""): [string, string][] =>
      typeof obj === "string"
        ? [[prefix, obj]]
        : Object.entries(obj as object).flatMap(([k, v]) => flat(v, prefix ? `${prefix}.${k}` : k));
    const viMap = new Map(flat(vi));
    for (const [key, text] of flat(en)) {
      expect(placeholders(viMap.get(key) ?? ""), key).toEqual(placeholders(text));
    }
  });
});
