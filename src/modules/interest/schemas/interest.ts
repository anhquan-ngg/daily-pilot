import { z } from "zod";
import { isoDateSchema, uuidSchema } from "@/lib/validation/common";

export const RATE_PERIODS = ["monthly", "annual"] as const;
export const BALANCE_METHODS = ["daily_balance", "period_end_balance"] as const;
export const POSTING_FREQUENCIES = ["daily", "monthly"] as const;

export const rateSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(?:[.,]\d{1,6})?$/, "invalid_rate")
  .transform((value) => Number(value.replace(",", ".")))
  .refine((value) => value >= 0 && value <= 100, "invalid_rate");

const checkboxSchema = z
  .literal("true")
  .optional()
  .transform((value) => value === "true");

export const interestTermsSchema = z.object({
  walletId: uuidSchema,
  effectiveFrom: isoDateSchema,
  enabled: checkboxSchema,
  rate: rateSchema,
  ratePeriod: z.enum(RATE_PERIODS),
  balanceMethod: z.enum(BALANCE_METHODS),
  postingFrequency: z.enum(POSTING_FREQUENCIES),
});

export type InterestTermsInput = z.input<typeof interestTermsSchema>;
export type InterestTermsValues = z.output<typeof interestTermsSchema>;
