import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/types/database";
import { isoToLocalDateTime, localDateTimeToIso, resolveLocalDateTime } from "../utils/date-time";
import { rescheduleEvent } from "./calendar-service";

type Call = { method: string; args: unknown[] };

/** Records the query builder chain and resolves `maybeSingle()` with `outcome`. */
function fakeClient(outcome: { data: { id: string } | null; error: { code: string } | null }) {
  const calls: Call[] = [];
  const builder: Record<string, (...args: unknown[]) => unknown> = {};
  for (const method of ["from", "update", "eq", "select"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ method, args });
      return builder;
    };
  }
  builder.maybeSingle = () => Promise.resolve(outcome);
  // The fake only implements the methods rescheduleEvent uses.
  return { client: builder as unknown as SupabaseClient<Database>, calls };
}

describe("rescheduleEvent", () => {
  const id = "6f1c2c0e-8f0e-4c1e-9a54-2f4a3b1c9d10";
  const expectedUpdatedAt = "2026-03-01T00:00:00.123456+00:00";

  it("updates only the schedule of the rendered version", async () => {
    const { client, calls } = fakeClient({ data: { id }, error: null });
    const result = await rescheduleEvent(client, {
      id,
      expectedUpdatedAt,
      allDay: false,
      startsAt: "2026-03-02T09:00:00+07:00",
      endsAt: "2026-03-02T10:00:00+07:00",
    });
    expect(result.error).toBeNull();
    expect(calls).toContainEqual({
      method: "update",
      args: [
        {
          all_day: false,
          start_date: null,
          end_date: null,
          starts_at: "2026-03-02T02:00:00.000Z",
          ends_at: "2026-03-02T03:00:00.000Z",
        },
      ],
    });
    expect(calls).toContainEqual({ method: "eq", args: ["id", id] });
    expect(calls).toContainEqual({ method: "eq", args: ["updated_at", expectedUpdatedAt] });
  });

  it("clears the time columns for all-day schedules", async () => {
    const { client, calls } = fakeClient({ data: { id }, error: null });
    await rescheduleEvent(client, {
      id,
      expectedUpdatedAt,
      allDay: true,
      startDate: "2026-03-02",
      endDate: "2026-03-03",
    });
    expect(calls).toContainEqual({
      method: "update",
      args: [{ all_day: true, start_date: "2026-03-02", end_date: "2026-03-03", starts_at: null, ends_at: null }],
    });
  });

  it("reports a stale write when no row matched the expected version", async () => {
    const { client } = fakeClient({ data: null, error: null });
    const result = await rescheduleEvent(client, {
      id,
      expectedUpdatedAt,
      allDay: true,
      startDate: "2026-03-02",
      endDate: "2026-03-02",
    });
    expect(result.error).toMatchObject({ code: "40001" });
  });

  it("passes database errors through", async () => {
    const { client } = fakeClient({ data: null, error: { code: "23514" } });
    const result = await rescheduleEvent(client, {
      id,
      expectedUpdatedAt,
      allDay: true,
      startDate: "2026-03-02",
      endDate: "2026-03-02",
    });
    expect(result.error).toEqual({ code: "23514" });
  });
});

describe("localDateTimeToIso", () => {
  it("converts Vietnam wall-clock time to UTC", () => {
    expect(localDateTimeToIso("2026-03-01T09:00", "Asia/Ho_Chi_Minh")).toBe("2026-03-01T02:00:00.000Z");
  });
  it("handles day rollover", () => {
    expect(localDateTimeToIso("2026-03-01T01:30", "Asia/Ho_Chi_Minh")).toBe("2026-02-28T18:30:00.000Z");
  });
  it("honours DST offsets", () => {
    expect(localDateTimeToIso("2026-07-01T09:00", "America/New_York")).toBe("2026-07-01T13:00:00.000Z");
    expect(localDateTimeToIso("2026-01-01T09:00", "America/New_York")).toBe("2026-01-01T14:00:00.000Z");
  });
});

describe("isoToLocalDateTime", () => {
  it("formats UTC instant back into wall-clock datetime-local string", () => {
    expect(isoToLocalDateTime("2026-03-01T02:00:00.000Z", "Asia/Ho_Chi_Minh")).toBe("2026-03-01T09:00");
    expect(isoToLocalDateTime("2026-07-01T13:00:00.000Z", "America/New_York")).toBe("2026-07-01T09:00");
  });
});

describe("resolveLocalDateTime", () => {
  const ny = "America/New_York";
  const firstOccurrence = "2026-11-01T05:30:00.000Z"; // 01:30 EDT
  const secondOccurrence = "2026-11-01T06:30:00.000Z"; // 01:30 EST

  it("keeps the stored instant when the field is unchanged, including the repeated DST hour", () => {
    expect(isoToLocalDateTime(secondOccurrence, ny)).toBe("2026-11-01T01:30");
    expect(resolveLocalDateTime("2026-11-01T01:30", ny, secondOccurrence)).toBe(secondOccurrence);
    expect(resolveLocalDateTime("2026-11-01T01:30", ny, firstOccurrence)).toBe(firstOccurrence);
  });

  it("prefers the original offset when a changed value lands in the repeated hour", () => {
    expect(resolveLocalDateTime("2026-11-01T01:15", ny, secondOccurrence)).toBe("2026-11-01T06:15:00.000Z");
    expect(resolveLocalDateTime("2026-11-01T01:15", ny, firstOccurrence)).toBe("2026-11-01T05:15:00.000Z");
  });

  it("falls back to plain conversion without an original or for unambiguous times", () => {
    expect(resolveLocalDateTime("2026-03-01T09:00", "Asia/Ho_Chi_Minh")).toBe("2026-03-01T02:00:00.000Z");
    expect(resolveLocalDateTime("2026-07-01T09:00", ny, secondOccurrence)).toBe("2026-07-01T13:00:00.000Z");
  });

  it("converts using the zone the form was rendered in, not the current preference", () => {
    const stored = "2026-07-01T13:00:00.000Z";
    const shown = isoToLocalDateTime(stored, ny);
    expect(resolveLocalDateTime(shown, ny, stored)).toBe(stored);
    expect(resolveLocalDateTime(shown, "Asia/Ho_Chi_Minh")).not.toBe(stored);
  });
});
