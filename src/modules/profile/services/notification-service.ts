import type { SupabaseClient } from "@supabase/supabase-js";
import { listEvents } from "@/modules/calendar/services/calendar-service";
import { listDebts } from "@/modules/debt/services/debt-service";
import { getRunningEntry } from "@/modules/time-tracking/services/time-service";
import type { Database } from "@/types/database";

export type AppNotification = {
  id: string;
  kind: "overdue_tasks" | "due_today_tasks" | "today_events" | "running_timer" | "debt_due_soon" | "debt_overdue";
  count: number;
  href: string;
};

export function buildNotifications(stats: {
  overdueTasks: number;
  dueTodayTasks: number;
  todayEvents: number;
  hasRunningTimer: boolean;
  debtsDueSoon?: number;
  debtsOverdue?: number;
}): AppNotification[] {
  const items: AppNotification[] = [];
  if (stats.overdueTasks > 0) {
    items.push({
      id: "overdue_tasks",
      kind: "overdue_tasks",
      count: stats.overdueTasks,
      href: "/tasks?view=overdue",
    });
  }
  if (stats.dueTodayTasks > 0) {
    items.push({
      id: "due_today_tasks",
      kind: "due_today_tasks",
      count: stats.dueTodayTasks,
      href: "/tasks?view=today",
    });
  }
  if (stats.todayEvents > 0) {
    items.push({
      id: "today_events",
      kind: "today_events",
      count: stats.todayEvents,
      href: "/calendar",
    });
  }
  if (stats.hasRunningTimer) {
    items.push({
      id: "running_timer",
      kind: "running_timer",
      count: 1,
      href: "/time",
    });
  }
  if (stats.debtsOverdue) {
    items.push({ id: "debt_overdue", kind: "debt_overdue", count: stats.debtsOverdue, href: "/debts" });
  }
  if (stats.debtsDueSoon) {
    items.push({ id: "debt_due_soon", kind: "debt_due_soon", count: stats.debtsDueSoon, href: "/debts" });
  }
  return items;
}

export type NotificationsResult = {
  items: AppNotification[];
  /**
   * True when at least one source failed to load or is not caught up (a debt whose statements are still pending),
   * so an empty list is not proof of "nothing to report".
   */
  hasError: boolean;
};

export async function getNotifications(
  client: SupabaseClient<Database>,
  today: string,
  timeZone: string,
): Promise<NotificationsResult> {
  const [taskStats, events, running, debtResult] = await Promise.allSettled([
    Promise.resolve(client.rpc("task_stats", { p_today: today })),
    listEvents(client, { from: today, to: today }, timeZone),
    getRunningEntry(client),
    listDebts(client),
  ]);
  const soon = new Date(`${today}T00:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 3);
  const through = soon.toISOString().slice(0, 10);
  const debts = debtResult.status === "fulfilled" ? debtResult.value.filter((d) => !d.archived_at) : [];
  const tasksOk = taskStats.status === "fulfilled" && !taskStats.value.error;
  const row = tasksOk ? taskStats.value.data?.[0] : undefined;
  const items = buildNotifications({
    overdueTasks: Number(row?.overdue ?? 0),
    dueTodayTasks: Number(row?.due_today ?? 0),
    todayEvents: events.status === "fulfilled" ? events.value.length : 0,
    hasRunningTimer: running.status === "fulfilled" && Boolean(running.value),
    debtsDueSoon: debts.filter((d) => Number(d.next_due_amount) > 0 && d.next_due_date && d.next_due_date <= through)
      .length,
    debtsOverdue: debts.filter((d) => Number(d.overdue_amount) > 0).length,
  });
  return {
    items,
    hasError:
      !tasksOk ||
      events.status === "rejected" ||
      running.status === "rejected" ||
      debtResult.status === "rejected" ||
      debts.some((d) => d.catch_up_pending),
  };
}
