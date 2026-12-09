import { TZDate } from "@date-fns/tz";

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC offset in minutes (east positive) of `timeZone` at the instant `ms`. */
export function utcOffsetMinutes(ms: number, timeZone: string): number {
  return -new TZDate(ms, timeZone).getTimezoneOffset();
}

/**
 * Interprets "YYYY-MM-DDTHH:mm" as wall-clock time in `timeZone` and returns the UTC ISO instant.
 * During a DST fall-back the same wall-clock time occurs twice; `preferOffsetMinutes` selects the occurrence
 * with that UTC offset, otherwise the default resolution applies.
 */
export function localDateTimeToIso(value: string, timeZone: string, preferOffsetMinutes?: number): string {
  const [date, time] = value.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const resolved = new TZDate(y, m - 1, d, hh, mm, 0, timeZone).getTime();
  if (preferOffsetMinutes !== undefined) {
    const wall = Date.UTC(y, m - 1, d, hh, mm);
    for (const probe of [wall - DAY_MS, wall + DAY_MS]) {
      const instant = wall - utcOffsetMinutes(probe, timeZone) * 60_000;
      if (
        utcOffsetMinutes(instant, timeZone) === preferOffsetMinutes &&
        isoToLocalDateTime(new Date(instant).toISOString(), timeZone) === value
      ) {
        return new Date(instant).toISOString();
      }
    }
  }
  return new Date(resolved).toISOString();
}

/** Formats a UTC ISO timestamp as "YYYY-MM-DDTHH:mm" in `timeZone` for `<input type="datetime-local">`. */
export function isoToLocalDateTime(iso: string, timeZone: string): string {
  const z = new TZDate(new Date(iso).getTime(), timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}T${pad(z.getHours())}:${pad(z.getMinutes())}`;
}

/**
 * Converts an edited local value back to UTC. An untouched value keeps its stored instant exactly (so a
 * repeated DST hour is not shifted); a changed value prefers the original UTC offset when its wall-clock time is ambiguous.
 */
export function resolveLocalDateTime(value: string, timeZone: string, originalIso?: string | null): string {
  if (!originalIso) return localDateTimeToIso(value, timeZone);
  const original = new Date(originalIso);
  if (Number.isNaN(original.getTime())) return localDateTimeToIso(value, timeZone);
  if (isoToLocalDateTime(original.toISOString(), timeZone) === value) return original.toISOString();
  return localDateTimeToIso(value, timeZone, utcOffsetMinutes(original.getTime(), timeZone));
}
