import { z } from "zod";
import { optionalText, uuidSchema } from "@/lib/validation/common";

export const TIME_CATEGORIES = [
  "work",
  "study",
  "personal_development",
  "exercise",
  "entertainment",
  "rest",
  "other",
] as const;

const optionalId = z
  .union([uuidSchema, z.literal("")])
  .optional()
  .transform((value) => (value ? value : undefined));

export const timerStartSchema = z.object({
  category: z.enum(TIME_CATEGORIES).default("work"),
  taskId: optionalId,
  projectId: optionalId,
  description: optionalText(500),
});

export const manualEntrySchema = z
  .object({
    category: z.enum(TIME_CATEGORIES).default("work"),
    taskId: optionalId,
    projectId: optionalId,
    description: optionalText(500),
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "invalid_datetime"),
    end: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "invalid_datetime"),
  })
  .refine((v) => v.end > v.start, { path: ["end"], message: "end_before_start" });

export type TimerStartValues = z.output<typeof timerStartSchema>;
export type ManualEntryValues = z.output<typeof manualEntrySchema>;
