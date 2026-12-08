import type { SupabaseClient } from "@supabase/supabase-js";
import { listEvents } from "@/modules/calendar/services/calendar-service";
import { getRunningEntry } from "@/modules/time-tracking/services/time-service";
import type { Database } from "@/types/database";

export type AppNotification = {
  id: string;
  kind: "overdue_tasks" | "due_today_tasks" | "today_events" | "running_timer";
  count: number;
  href: string;
};

export function buildNotifications(stats: {
  overdueTasks: number;
  dueTodayTasks: number;
  todayEvents: number;
  hasRunningTimer: boolean;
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
  return items;
}

export type NotificationsResult = {
  items: AppNotification[];
  /** True when at least one source failed to load, so an empty list is not proof of "nothing to report". */
  hasError: boolean;
};

export async function getNotifications(
  client: SupabaseClient<Database>,
  today: string,
  timeZone: string,
): Promise<NotificationsResult> {
  const [taskStats, events, running] = await Promise.allSettled([
    Promise.resolve(client.rpc("task_stats", { p_today: today })),
    listEvents(client, { from: today, to: today }, timeZone),
    getRunningEntry(client),
  ]);
  const tasksOk = taskStats.status === "fulfilled" && !taskStats.value.error;
  const row = tasksOk ? taskStats.value.data?.[0] : undefined;
  const items = buildNotifications({
    overdueTasks: Number(row?.overdue ?? 0),
    dueTodayTasks: Number(row?.due_today ?? 0),
    todayEvents: events.status === "fulfilled" ? events.value.length : 0,
    hasRunningTimer: running.status === "fulfilled" && Boolean(running.value),
  });
  return { items, hasError: !tasksOk || events.status === "rejected" || running.status === "rejected" };
}
