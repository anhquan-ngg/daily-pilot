import { z } from "zod";
import { colorSchema, uuidSchema } from "@/lib/validation/common";

export const CATEGORY_KINDS = ["expense", "income"] as const;

export const categoryFormSchema = z.object({
  kind: z.enum(CATEGORY_KINDS),
  name: z.string().trim().min(1, "required").max(60),
  color: colorSchema.optional(),
});

export type CategoryFormInput = z.input<typeof categoryFormSchema>;
export type CategoryFormValues = z.output<typeof categoryFormSchema>;

export const categoryUpdateSchema = categoryFormSchema.omit({ kind: true }).extend({ id: uuidSchema });

export const categoryArchiveSchema = z.object({
  id: uuidSchema,
  archived: z.enum(["true", "false"]).transform((v) => v === "true"),
});
