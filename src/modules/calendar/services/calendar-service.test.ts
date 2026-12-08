import { describe, expect, it } from "vitest";
import { isoToLocalDateTime, localDateTimeToIso, resolveLocalDateTime } from "./calendar-service";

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
