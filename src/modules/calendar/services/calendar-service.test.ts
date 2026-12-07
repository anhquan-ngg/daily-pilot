import { describe, expect, it } from "vitest";
import { localDateTimeToIso } from "./calendar-service";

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
