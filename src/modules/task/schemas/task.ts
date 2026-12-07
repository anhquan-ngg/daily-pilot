import { z } from "zod";
import { isoDateSchema, optionalText, uuidSchema } from "@/lib/validation/common";

export const TASK_STATUSES = ["todo", "in_progress", "completed", "cancelled"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

export const taskFormSchema = z.object({
  title: z.string().trim().min(1, "required").max(200),
  description: optionalText(5000),
  priority: z.enum(TASK_PRIORITIES).default("medium"),
  status: z.enum(TASK_STATUSES).default("todo"),
  dueOn: z
    .union([isoDateSchema, z.literal("")])
    .optional()
    .transform((value) => (value ? value : undefined)),
  projectId: z
    .union([uuidSchema, z.literal("")])
    .optional()
    .transform((value) => (value ? value : undefined)),
});

export type TaskFormInput = z.input<typeof taskFormSchema>;
export type TaskFormValues = z.output<typeof taskFormSchema>;

export const taskFilterSchema = z.object({
  view: z.enum(["today", "upcoming", "overdue", "completed", "all"]).default("today"),
  q: z.string().trim().max(100).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  projectId: uuidSchema.optional(),
});

export type TaskFilters = z.output<typeof taskFilterSchema>;

export const projectFormSchema = z.object({
  name: z.string().trim().min(1, "required").max(80),
});
