import { describe, expect, it, vi } from "vitest";
import { preferencesSchema } from "../schemas/preferences";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { buildNotifications, getNotifications } from "./notification-service";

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

describe("getNotifications", () => {
  function fakeClient(opts: { rpc: unknown; timed?: unknown; running?: unknown; debts?: unknown }) {
    const empty = { data: [], error: null };
    const chain = (): Record<string, unknown> => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "lt", "gt", "lte", "gte", "order", "is"]) q[m] = () => q;
      q.maybeSingle = () => Promise.resolve(opts.running ?? { data: null, error: null });
      q.then = (res: (v: unknown) => unknown) => Promise.resolve(opts.timed ?? empty).then(res);
      return q;
    };
    return {
      rpc: vi.fn((name: string) => Promise.resolve(name === "debt_overview" ? (opts.debts ?? empty) : opts.rpc)),
      from: vi.fn(() => chain()),
    } as unknown as SupabaseClient<Database>;
  }

  it("reports a task_stats RPC error instead of treating it as no notifications", async () => {
    const client = fakeClient({ rpc: { data: null, error: { message: "boom" } } });
    const result = await getNotifications(client, "2026-03-01", "Asia/Ho_Chi_Minh");
    expect(result).toEqual({ items: [], hasError: true });
  });

  it("keeps task notifications when the calendar query fails", async () => {
    const client = fakeClient({
      rpc: { data: [{ overdue: 2, due_today: 0 }], error: null },
      timed: { data: null, error: { message: "boom" } },
    });
    const result = await getNotifications(client, "2026-03-01", "Asia/Ho_Chi_Minh");
    expect(result.hasError).toBe(true);
    expect(result.items.map((i) => i.kind)).toEqual(["overdue_tasks"]);
  });

  it("reports overdue and due-soon debt while ignoring archived or later accounts", async () => {
    const client = fakeClient({
      rpc: { data: [], error: null },
      debts: {
        error: null,
        data: [
          { archived_at: null, overdue_amount: 100, next_due_amount: 0 },
          { archived_at: null, overdue_amount: 0, next_due_amount: 100, next_due_date: "2026-03-04" },
          { archived_at: null, overdue_amount: 0, next_due_amount: 100, next_due_date: "2026-03-05" },
          { archived_at: "archived", overdue_amount: 100 },
        ],
      },
    });
    const result = await getNotifications(client, "2026-03-01", "Asia/Ho_Chi_Minh");
    expect(result.items.map(({ kind, count }) => [kind, count])).toEqual([
      ["debt_overdue", 1],
      ["debt_due_soon", 1],
    ]);
    expect(result.hasError).toBe(false);
  });

  it("does not report 'nothing to pay' while a debt's statements are still pending", async () => {
    const client = fakeClient({
      rpc: { data: [], error: null },
      debts: {
        error: null,
        data: [{ archived_at: null, overdue_amount: 0, next_due_amount: 0, catch_up_pending: true }],
      },
    });
    expect(await getNotifications(client, "2026-03-01", "Asia/Ho_Chi_Minh")).toEqual({ items: [], hasError: true });
  });

  it("returns no error when everything loads", async () => {
    const client = fakeClient({ rpc: { data: [{ overdue: 0, due_today: 0 }], error: null } });
    expect(await getNotifications(client, "2026-03-01", "Asia/Ho_Chi_Minh")).toEqual({ items: [], hasError: false });
  });
});
