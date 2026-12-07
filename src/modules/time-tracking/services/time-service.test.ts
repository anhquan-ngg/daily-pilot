import { describe, expect, it } from "vitest";
import { elapsedSeconds } from "./time-service";

describe("elapsedSeconds", () => {
  const started_at = "2026-03-01T01:00:00.000Z";
  it("measures a finished entry from persisted timestamps", () => {
    expect(elapsedSeconds({ started_at, ended_at: "2026-03-01T02:30:00.000Z" }, new Date("2030-01-01"))).toBe(5400);
  });
  it("measures a running entry against the supplied clock", () => {
    expect(elapsedSeconds({ started_at, ended_at: null }, new Date("2026-03-01T01:00:42.900Z"))).toBe(42);
  });
  it("never goes negative when the client clock lags", () => {
    expect(elapsedSeconds({ started_at, ended_at: null }, new Date("2026-03-01T00:59:00Z"))).toBe(0);
  });
});
