import { z } from "zod";
import { isIsoDate } from "@/lib/utils/dates";
import { parseMoneyInput } from "@/lib/utils/money";

export const uuidSchema = z.uuid();

export const isoDateSchema = z.string().refine(isIsoDate, { message: "invalid_date" });

/** Form-friendly money field: accepts "1.500.000", yields whole VND. */
export const moneyInputSchema = z.string().transform((value, ctx) => {
  const parsed = parseMoneyInput(value);
  if (parsed === null) {
    ctx.addIssue({ code: "custom", message: "invalid_amount" });
    return z.NEVER;
  }
  return parsed;
});

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

export const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export function isSafeIdempotencyKey(value: string): boolean {
  return value.length >= 8 && value.length <= 128;
}
