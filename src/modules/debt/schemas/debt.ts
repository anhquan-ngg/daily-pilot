import { z } from "zod";
import { isoDateSchema, moneyInputSchema, optionalText, uuidSchema } from "@/lib/validation/common";
import { POSTING_FREQUENCIES, RATE_PERIODS, rateSchema } from "@/modules/interest/schemas/interest";

export const DEBT_TYPES = ["credit_card", "pay_later"] as const;
export const COMPOUNDING = ["simple", "compound"] as const;
const daySchema = z
  .string()
  .regex(/^\d{1,2}$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(31));
const nonNegativeMoney = z.union([
  z
    .string()
    .regex(/^0$/)
    .transform(() => 0),
  moneyInputSchema,
]);
const terms = z.object({
  rate: rateSchema,
  ratePeriod: z.enum(RATE_PERIODS),
  compounding: z.enum(COMPOUNDING),
  postingFrequency: z.enum(POSTING_FREQUENCIES),
});

export const createDebtSchema = terms
  .extend({
    name: z.string().trim().min(1, "required").max(80),
    type: z.enum(DEBT_TYPES),
    openingDebt: nonNegativeMoney,
    creditor: optionalText(120),
    creditLimit: moneyInputSchema.optional(),
    openedOn: isoDateSchema,
    statementDay: daySchema,
    dueDay: daySchema,
    grace: z
      .literal("true")
      .optional()
      .transform((value) => value === "true"),
  })
  .refine(({ grace, postingFrequency }) => !grace || postingFrequency === "monthly", {
    path: ["postingFrequency"],
    message: "grace_requires_monthly",
  });

export const debtTermsSchema = terms.extend({ walletId: uuidSchema, effectiveFrom: isoDateSchema });
export const debtMetadataSchema = z.object({
  walletId: uuidSchema,
  creditor: optionalText(120),
  creditLimit: moneyInputSchema.optional(),
});
export const reversalSchema = z.object({ id: uuidSchema });

export const repaymentSchema = z
  .object({
    sourceWalletId: uuidSchema,
    debtWalletId: uuidSchema,
    amount: moneyInputSchema,
    principal: nonNegativeMoney,
    interest: nonNegativeMoney,
    occurredOn: isoDateSchema,
    note: optionalText(1000),
    idempotencyKey: z.uuid(),
  })
  .refine(({ amount, principal, interest }) => BigInt(principal) + BigInt(interest) === BigInt(amount), {
    path: ["amount"],
    message: "allocation_mismatch",
  });

export type DebtValues = z.output<typeof createDebtSchema>;
export type DebtTermsValues = z.output<typeof debtTermsSchema>;
export type DebtMetadataValues = z.output<typeof debtMetadataSchema>;
export type RepaymentValues = z.output<typeof repaymentSchema>;
