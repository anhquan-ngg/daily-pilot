import { z } from "zod";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { isoDateSchema, optionalText, uuidSchema } from "@/lib/validation/common";
import { resolveLocalDateTime } from "../utils/date-time";

export const EVENT_CATEGORIES = ["general", "work", "personal", "health", "study", "finance", "time_block"] as const;

const localDateTime = z.iso.datetime({ local: true, precision: -1 }).refine((value) => value.length === 16);
const instant = z.iso.datetime({ offset: true });
const SUPPORTED_TIMEZONES = new Set(Intl.supportedValuesOf("timeZone"));

const eventFields = z.object({
  title: z.string().trim().min(1, "required").max(200),
  description: optionalText(5000),
  allDay: z.boolean().default(false),
  category: z.enum(EVENT_CATEGORIES).default("general"),
  start: z.string(),
  end: z.string(),
});

type FormSchedule = Pick<z.output<typeof eventFields>, "allDay" | "start" | "end"> & {
  originalStartsAt?: string;
  originalEndsAt?: string;
};

function resolveSchedule(value: FormSchedule, timeZone: string, ctx: z.RefinementCtx) {
  const schema = value.allDay ? isoDateSchema : localDateTime;
  for (const key of ["start", "end"] as const) {
    if (!schema.safeParse(value[key]).success) {
      ctx.addIssue({ code: "custom", path: [key], message: value.allDay ? "invalid_date" : "invalid_datetime" });
    }
  }
  if (ctx.issues.length > 0) return null;

  const start = value.allDay ? value.start : resolveLocalDateTime(value.start, timeZone, value.originalStartsAt);
  const end = value.allDay ? value.end : resolveLocalDateTime(value.end, timeZone, value.originalEndsAt);
  const ordered = value.allDay ? end >= start : Date.parse(end) > Date.parse(start);
  if (!ordered) {
    ctx.addIssue({ code: "custom", path: ["end"], message: "end_before_start" });
    return null;
  }
  return { start, end };
}

export function eventFormSchema(timeZone: string) {
  return eventFields.transform((values, ctx) => {
    const schedule = resolveSchedule(values, timeZone, ctx);
    return schedule ? { ...values, ...schedule } : z.NEVER;
  });
}

export function eventUpdateSchema(preferenceTimeZone: string) {
  return eventFields
    .extend({
      id: uuidSchema,
      timeZone: z
        .string()
        .refine((tz) => tz === DEFAULT_TIMEZONE || SUPPORTED_TIMEZONES.has(tz), { message: "invalid_timezone" })
        .optional(),
      originalStartsAt: instant.optional(),
      originalEndsAt: instant.optional(),
    })
    .transform(({ timeZone, originalStartsAt, originalEndsAt, ...values }, ctx) => {
      const schedule = resolveSchedule(
        { ...values, originalStartsAt, originalEndsAt },
        timeZone ?? preferenceTimeZone,
        ctx,
      );
      return schedule ? { ...values, ...schedule } : z.NEVER;
    });
}

/**
 * A drag-and-drop move or resize. Only the schedule changes; `expectedUpdatedAt` rejects the write when the event
 * was edited elsewhere after the calendar was rendered.
 */
export const eventRescheduleSchema = z
  .discriminatedUnion("allDay", [
    z.object({
      id: uuidSchema,
      expectedUpdatedAt: instant,
      allDay: z.literal(true),
      startDate: isoDateSchema,
      endDate: isoDateSchema,
    }),
    z.object({
      id: uuidSchema,
      expectedUpdatedAt: instant,
      allDay: z.literal(false),
      startsAt: instant,
      endsAt: instant,
    }),
  ])
  .superRefine((value, ctx) => {
    const ordered = value.allDay
      ? value.endDate >= value.startDate
      : new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime();
    if (!ordered)
      ctx.addIssue({ code: "custom", path: [value.allDay ? "endDate" : "endsAt"], message: "end_before_start" });
  });

export type EventReschedule = z.output<typeof eventRescheduleSchema>;

export type ResolvedEventForm = z.output<ReturnType<typeof eventFormSchema>>;
