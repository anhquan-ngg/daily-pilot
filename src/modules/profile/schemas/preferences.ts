import { z } from "zod";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";

export const SUPPORTED_TIMEZONES = Intl.supportedValuesOf("timeZone");

export const preferencesSchema = z.object({
  displayName: z.string().trim().max(120).optional(),
  locale: z.enum(["vi", "en"]),
  theme: z.enum(["light", "dark", "system"]),
  timezone: z
    .string()
    .refine((tz) => tz === DEFAULT_TIMEZONE || SUPPORTED_TIMEZONES.includes(tz), { message: "invalid_timezone" }),
  currency: z.string().regex(/^[A-Z]{3}$/),
  weekStartsOn: z.coerce.number().int().min(0).max(6),
  focusMinutes: z.coerce.number().int().min(1).max(180).default(25),
  shortBreakMinutes: z.coerce.number().int().min(1).max(60).default(5),
  longBreakMinutes: z.coerce.number().int().min(1).max(120).default(15),
});

export type PreferencesInput = z.input<typeof preferencesSchema>;
export type PreferencesValues = z.output<typeof preferencesSchema>;
