import { z } from "zod";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { isoDateSchema, optionalText, uuidSchema } from "@/lib/validation/common";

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

const SUPPORTED_TIMEZONES = new Set(Intl.supportedValuesOf("timeZone"));

/** Extra fields sent when editing: the zone the form was rendered in and the stored instants it started from. */
export const eventUpdateSchema = eventFormSchema.and(
  z.object({
    id: uuidSchema,
    timeZone: z
      .string()
      .refine((tz) => tz === DEFAULT_TIMEZONE || SUPPORTED_TIMEZONES.has(tz), { message: "invalid_timezone" })
      .optional(),
    originalStartsAt: z.iso.datetime({ offset: true }).optional(),
    originalEndsAt: z.iso.datetime({ offset: true }).optional(),
  }),
);

export type EventFormInput = z.input<typeof eventFormSchema>;
export type EventFormValues = z.output<typeof eventFormSchema>;
