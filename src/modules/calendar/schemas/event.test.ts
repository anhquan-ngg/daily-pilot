import { describe, expect, it } from "vitest";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import { eventFormSchema, eventRescheduleSchema, eventUpdateSchema } from "./event";

const id = "6f1c2c0e-8f0e-4c1e-9a54-2f4a3b1c9d10";
const expectedUpdatedAt = "2026-03-01T00:00:00.123456+00:00";

describe("calendar forms", () => {
  const ny = "America/New_York";
  const fallback = {
    id,
    title: "Renamed event",
    timeZone: ny,
    start: "2026-11-01T01:45",
    end: "2026-11-01T01:15",
    originalStartsAt: "2026-11-01T05:45:00.000Z",
    originalEndsAt: "2026-11-01T06:15:00.000Z",
  };

  it("preserves a valid event crossing the repeated hour on a title-only edit", () => {
    expect(eventUpdateSchema(DEFAULT_TIMEZONE).parse(fallback)).toMatchObject({
      title: fallback.title,
      start: fallback.originalStartsAt,
      end: fallback.originalEndsAt,
    });
  });

  it("rejects times that resolve to the same instant even if wall-clock end is later", () => {
    const result = eventFormSchema(ny).safeParse({ title: "Gap", start: "2026-03-08T02:30", end: "2026-03-08T03:30" });
    expect(result.error?.issues).toContainEqual({ code: "custom", path: ["end"], message: "end_before_start" });
  });

  it("rejects a genuinely reversed timed edit and a malformed wall-clock time", () => {
    const schema = eventUpdateSchema(DEFAULT_TIMEZONE);
    expect(schema.safeParse({ ...fallback, end: "2026-11-01T00:30" }).error?.issues).toContainEqual({
      code: "custom",
      path: ["end"],
      message: "end_before_start",
    });
    expect(schema.safeParse({ ...fallback, end: "2026-02-30T25:00" }).error?.issues).toContainEqual({
      code: "custom",
      path: ["end"],
      message: "invalid_datetime",
    });
  });

  it("allows same-day all-day events but still rejects reversed date ranges", () => {
    const allDay = { ...fallback, allDay: true, start: "2026-11-01", end: "2026-11-01" };
    const schema = eventUpdateSchema(DEFAULT_TIMEZONE);
    expect(schema.parse(allDay)).toMatchObject({ start: allDay.start, end: allDay.end });
    expect(schema.safeParse({ ...allDay, end: "2026-10-31" }).error?.issues).toContainEqual({
      code: "custom",
      path: ["end"],
      message: "end_before_start",
    });
  });
});

describe("eventRescheduleSchema", () => {
  it("accepts timed and all-day schedules", () => {
    expect(
      eventRescheduleSchema.safeParse({
        id,
        expectedUpdatedAt,
        allDay: false,
        startsAt: "2026-03-02T02:00:00.000Z",
        endsAt: "2026-03-02T03:00:00.000Z",
      }).success,
    ).toBe(true);
    expect(
      eventRescheduleSchema.safeParse({
        id,
        expectedUpdatedAt,
        allDay: true,
        startDate: "2026-03-02",
        endDate: "2026-03-02",
      }).success,
    ).toBe(true);
  });

  it("rejects an end that is not after the start", () => {
    const timed = eventRescheduleSchema.safeParse({
      id,
      expectedUpdatedAt,
      allDay: false,
      startsAt: "2026-03-02T03:00:00Z",
      endsAt: "2026-03-02T10:00:00+07:00",
    });
    expect(timed.success).toBe(false);
    expect(timed.error?.issues[0]).toMatchObject({ path: ["endsAt"], message: "end_before_start" });
    const allDay = eventRescheduleSchema.safeParse({
      id,
      expectedUpdatedAt,
      allDay: true,
      startDate: "2026-03-03",
      endDate: "2026-03-02",
    });
    expect(allDay.error?.issues[0]).toMatchObject({ path: ["endDate"] });
  });

  it("requires the rendered version and well-formed values", () => {
    const base = { id, allDay: true, startDate: "2026-03-02", endDate: "2026-03-02" };
    expect(eventRescheduleSchema.safeParse(base).success).toBe(false);
    expect(eventRescheduleSchema.safeParse({ ...base, expectedUpdatedAt, startDate: "2026-02-30" }).success).toBe(
      false,
    );
    expect(eventRescheduleSchema.safeParse({ ...base, expectedUpdatedAt, id: "nope" }).success).toBe(false);
    expect(
      eventRescheduleSchema.safeParse({
        id,
        expectedUpdatedAt,
        allDay: false,
        startsAt: "2026-03-02",
        endsAt: "2026-03-03",
      }).success,
    ).toBe(false);
  });
});
