import { z } from "zod";
import { colorSchema, optionalText, uuidSchema } from "@/lib/validation/common";

export const WALLET_TYPES = ["cash", "bank", "e_wallet", "savings", "credit_card", "other"] as const;

const openingBalance = z
  .string()
  .trim()
  .default("")
  .transform((value, ctx) => {
    if (value === "") return 0;
    const negative = value.startsWith("-");
    const digits = value.replace(/^-/, "").replace(/[.,\s]/g, "");
    if (!/^\d+$/.test(digits) || !Number.isSafeInteger(Number(digits))) {
      ctx.addIssue({ code: "custom", message: "invalid_amount" });
      return z.NEVER;
    }
    return negative ? -Number(digits) : Number(digits);
  });

export const walletFormSchema = z.object({
  name: z.string().trim().min(1, "required").max(80),
  type: z.enum(WALLET_TYPES),
  openingBalance,
  color: colorSchema.optional(),
  description: optionalText(500),
});

export type WalletFormInput = z.input<typeof walletFormSchema>;
export type WalletFormValues = z.output<typeof walletFormSchema>;

// Existing pay-later wallets must stay editable, but this does not allow creating new ones.
export const WALLET_UPDATE_TYPES = [...WALLET_TYPES, "pay_later"] as const;

export const walletUpdateSchema = walletFormSchema
  .omit({ openingBalance: true, type: true })
  .extend({ id: uuidSchema, type: z.enum(WALLET_UPDATE_TYPES) });

export type WalletUpdateValues = z.output<typeof walletUpdateSchema>;

export const walletFilterSchema = z.object({
  type: z.enum(WALLET_TYPES).optional(),
  archived: z.enum(["1"]).optional(),
});

export type WalletFilters = z.output<typeof walletFilterSchema>;
