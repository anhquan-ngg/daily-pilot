import { describe, expect, it } from "vitest";
import { dayBounds, formatDuration, isIsoDate, parseRange, rangeBounds, rangeFor, todayIn } from "./dates";

const TZ = "Asia/Ho_Chi_Minh";

describe("todayIn", () => {
  it("uses the local calendar date, not UTC", () => {
    // 18:30 UTC on Jan 31 is 01:30 on Feb 1 in Vietnam (UTC+7).
    expect(todayIn(TZ, new Date("2026-01-31T18:30:00Z"))).toBe("2026-02-01");
    expect(todayIn("UTC", new Date("2026-01-31T18:30:00Z"))).toBe("2026-01-31");
  });
});

describe("rangeFor", () => {
  const now = new Date("2026-02-15T05:00:00Z");
  it("computes month boundaries including leap years", () => {
    expect(rangeFor("month", TZ, 1, now)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(rangeFor("month", TZ, 1, new Date("2028-02-10T05:00:00Z"))).toEqual({
      from: "2028-02-01",
      to: "2028-02-29",
    });
  });
  it("respects week start", () => {
    // 2026-02-15 is a Sunday.
    expect(rangeFor("week", TZ, 1, now)).toEqual({ from: "2026-02-09", to: "2026-02-15" });
    expect(rangeFor("week", TZ, 0, now)).toEqual({ from: "2026-02-15", to: "2026-02-21" });
  });
  it("computes year and today", () => {
    expect(rangeFor("year", TZ, 1, now)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(rangeFor("today", TZ, 1, now)).toEqual({ from: "2026-02-15", to: "2026-02-15" });
  });
});

describe("parseRange", () => {
  const now = new Date("2026-02-15T05:00:00Z");
  it("falls back to the current month for unknown presets", () => {
    expect(parseRange({ range: "bogus" }, TZ, 1, now).preset).toBe("month");
  });
  it("accepts and normalizes custom ranges", () => {
    expect(parseRange({ range: "custom", from: "2026-03-10", to: "2026-03-01" }, TZ, 1, now)).toEqual({
      preset: "custom",
      range: { from: "2026-03-01", to: "2026-03-10" },
    });
  });
  it("rejects invalid custom dates", () => {
    expect(parseRange({ range: "custom", from: "2026-02-30", to: "2026-03-01" }, TZ, 1, now).preset).toBe("month");
  });
});

describe("isIsoDate", () => {
  it("validates real calendar dates", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-2-9")).toBe(false);
  });
});

describe("dayBounds", () => {
  it("maps a local day to UTC instants", () => {
    const { start, end } = dayBounds("2026-02-01", TZ);
    expect(start.toISOString()).toBe("2026-01-31T17:00:00.000Z");
    expect(end.toISOString()).toBe("2026-02-01T17:00:00.000Z");
  });
  it("handles DST transitions (23-hour day)", () => {
    const { start, end } = dayBounds("2026-03-08", "America/New_York");
    expect((end.getTime() - start.getTime()) / 3600000).toBe(23);
  });
  it("spans multi-day ranges", () => {
    const { start, end } = rangeBounds({ from: "2026-02-01", to: "2026-02-02" }, TZ);
    expect((end.getTime() - start.getTime()) / 3600000).toBe(48);
  });
});

describe("formatDuration", () => {
  it("formats mm:ss and h:mm:ss", () => {
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(-3)).toBe("00:00");
  });
});
