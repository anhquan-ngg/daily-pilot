import { describe, expect, it } from "vitest";
import { eventRescheduleSchema } from "./event";

const id = "6f1c2c0e-8f0e-4c1e-9a54-2f4a3b1c9d10";
const expectedUpdatedAt = "2026-03-01T00:00:00.123456+00:00";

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
