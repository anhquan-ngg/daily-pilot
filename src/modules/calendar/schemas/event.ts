import { z } from "zod";
import { isoDateSchema, optionalText } from "@/lib/validation/common";

export const EVENT_CATEGORIES = ["general", "work", "personal", "health", "study", "finance", "time_block"] as const;

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "invalid_datetime");

export const eventFormSchema = z
  .object({
    title: z.string().trim().min(1, "required").max(200),
    description: optionalText(5000),
    allDay: z.boolean().default(false),
    category: z.enum(EVENT_CATEGORIES).default("general"),
    // Local wall-clock values from the form; converted with the user's timezone on the server.
    start: z.string(),
    end: z.string(),
  })
  .superRefine((value, ctx) => {
    const schema = value.allDay ? isoDateSchema : localDateTime;
    for (const key of ["start", "end"] as const) {
      if (!schema.safeParse(value[key]).success) {
        ctx.addIssue({ code: "custom", path: [key], message: value.allDay ? "invalid_date" : "invalid_datetime" });
      }
    }
    if (ctx.issues.length === 0 && value.end < value.start) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "end_before_start" });
    }
    if (ctx.issues.length === 0 && !value.allDay && value.end === value.start) {
      ctx.addIssue({ code: "custom", path: ["end"], message: "end_before_start" });
    }
  });

export type EventFormInput = z.input<typeof eventFormSchema>;
export type EventFormValues = z.output<typeof eventFormSchema>;
