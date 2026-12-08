import { describe, expect, it } from "vitest";
import { preferencesSchema } from "../schemas/preferences";
import { buildNotifications } from "./notification-service";

describe("buildNotifications", () => {
  it("returns only non-zero notification items in priority order", () => {
    const items = buildNotifications({
      overdueTasks: 2,
      dueTodayTasks: 0,
      todayEvents: 3,
      hasRunningTimer: true,
    });
    expect(items.map((i) => ({ kind: i.kind, count: i.count, href: i.href }))).toEqual([
      { kind: "overdue_tasks", count: 2, href: "/tasks?view=overdue" },
      { kind: "today_events", count: 3, href: "/calendar" },
      { kind: "running_timer", count: 1, href: "/time" },
    ]);
  });

  it("returns empty array when everything is clear", () => {
    expect(buildNotifications({ overdueTasks: 0, dueTodayTasks: 0, todayEvents: 0, hasRunningTimer: false })).toEqual(
      [],
    );
  });
});

describe("preferencesSchema pomodoro bounds", () => {
  it("validates focus, short break, and long break minutes", () => {
    const valid = preferencesSchema.safeParse({
      locale: "vi",
      theme: "system",
      timezone: "Asia/Ho_Chi_Minh",
      currency: "VND",
      weekStartsOn: "1",
      focusMinutes: "30",
      shortBreakMinutes: "10",
      longBreakMinutes: "20",
    });
    expect(valid.success).toBe(true);

    const invalid = preferencesSchema.safeParse({
      locale: "vi",
      theme: "system",
      timezone: "Asia/Ho_Chi_Minh",
      currency: "VND",
      weekStartsOn: "1",
      focusMinutes: "200",
      shortBreakMinutes: "5",
      longBreakMinutes: "15",
    });
    expect(invalid.success).toBe(false);
  });
});
