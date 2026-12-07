export const MAX_SAFE_AMOUNT = Number.MAX_SAFE_INTEGER;

/** Formats whole minor units (VND has none) per locale, e.g. "1.500.000 ₫" / "VND 1,500,000". */
export function formatMoney(amount: number, locale: string, currency = "VND"): string {
  if (currency === "VND" && locale === "en") {
    return `VND ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(amount)}`;
  }
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "VND" ? 0 : 2,
  }).format(amount);
}

/**
 * Parses user input into whole VND. Accepts "1.500.000", "1,500,000" and "1500000".
 * Returns null for anything that is not a positive safe integer.
 */
export function parseMoneyInput(input: string): number | null {
  const digits = input.trim().replace(/[.,\s]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}
