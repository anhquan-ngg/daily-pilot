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

export async function getNotifications(
  client: SupabaseClient<Database>,
  today: string,
  timeZone: string,
): Promise<AppNotification[]> {
  const [taskStats, events, running] = await Promise.all([
    client.rpc("task_stats", { p_today: today }),
    listEvents(client, { from: today, to: today }, timeZone),
    getRunningEntry(client),
  ]);
  const row = taskStats.data?.[0];
  return buildNotifications({
    overdueTasks: Number(row?.overdue ?? 0),
    dueTodayTasks: Number(row?.due_today ?? 0),
    todayEvents: events.length,
    hasRunningTimer: Boolean(running),
  });
}
