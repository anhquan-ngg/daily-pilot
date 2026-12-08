import { z } from "zod";
import { isoDateSchema, moneyInputSchema, optionalText, uuidSchema } from "@/lib/validation/common";

const idempotencyKey = z.string().min(8).max(128).optional();

const transactionFields = z.object({
  type: z.enum(["income", "expense"]),
  walletId: uuidSchema,
  amount: moneyInputSchema,
  occurredOn: isoDateSchema,
  categoryId: uuidSchema.optional(),
  description: optionalText(200),
  note: optionalText(1000),
  refundOfId: uuidSchema.optional(),
  idempotencyKey,
});

export const transactionFormSchema = transactionFields.refine((v) => !v.refundOfId || v.type === "income", {
  path: ["type"],
  message: "generic",
});

export type TransactionFormInput = z.input<typeof transactionFormSchema>;
export type TransactionFormValues = z.output<typeof transactionFormSchema>;

export const transactionUpdateSchema = transactionFields
  .omit({ type: true, refundOfId: true, idempotencyKey: true })
  .extend({ id: uuidSchema });

const transferFields = z.object({
  fromWalletId: uuidSchema,
  toWalletId: uuidSchema,
  amount: moneyInputSchema,
  occurredOn: isoDateSchema,
  note: optionalText(1000),
});

export const transferFormSchema = transferFields
  .extend({ idempotencyKey })
  .refine((v) => v.fromWalletId !== v.toWalletId, { path: ["toWalletId"], message: "same_wallet" });

export type TransferFormInput = z.input<typeof transferFormSchema>;
export type TransferFormValues = z.output<typeof transferFormSchema>;

export const transferUpdateSchema = transferFields
  .extend({ id: uuidSchema })
  .refine((v) => v.fromWalletId !== v.toWalletId, { path: ["toWalletId"], message: "same_wallet" });

export const transactionFilterSchema = z.object({
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  walletId: uuidSchema.optional(),
  type: z.enum(["income", "expense", "transfer"]).optional(),
  categoryId: uuidSchema.optional(),
  minAmount: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  maxAmount: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export type TransactionFilters = z.output<typeof transactionFilterSchema>;

export const TRANSACTIONS_PAGE_SIZE = 25;
