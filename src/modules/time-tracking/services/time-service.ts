import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TimeEntryRow } from "@/types/database";
import type { ManualEntryValues, TimerStartValues } from "../schemas/time-entry";
import { localDateTimeToIso } from "@/modules/calendar/services/calendar-service";
import type { DateRange } from "@/lib/utils/dates";
import { rangeBounds } from "@/lib/utils/dates";

type Client = SupabaseClient<Database>;

export type TimeEntryListItem = TimeEntryRow & {
  task: { title: string } | null;
  project: { name: string } | null;
};

export async function getRunningEntry(client: Client) {
  const { data, error } = await client
    .from("time_entries")
    .select("*, task:tasks(title), project:projects(name)")
    .is("ended_at", null)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as TimeEntryListItem | null;
}

export async function listEntries(client: Client, range: DateRange, timeZone: string) {
  const { start, end } = rangeBounds(range, timeZone);
  const { data, error } = await client
    .from("time_entries")
    .select("*, task:tasks(title), project:projects(name)")
    .not("ended_at", "is", null)
    .gte("started_at", start.toISOString())
    .lt("started_at", end.toISOString())
    .order("started_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data as unknown as TimeEntryListItem[];
}

export function startTimer(client: Client, values: TimerStartValues) {
  return client.rpc("start_time_entry", {
    p_category: values.category,
    p_task_id: values.taskId ?? null,
    p_project_id: values.projectId ?? null,
    p_description: values.description ?? null,
  });
}

export function stopTimer(client: Client) {
  return client.rpc("stop_time_entry");
}

export function createManualEntry(client: Client, userId: string, values: ManualEntryValues, timeZone: string) {
  return client
    .from("time_entries")
    .insert({
      user_id: userId,
      category: values.category,
      task_id: values.taskId ?? null,
      project_id: values.projectId ?? null,
      description: values.description ?? null,
      started_at: localDateTimeToIso(values.start, timeZone),
      ended_at: localDateTimeToIso(values.end, timeZone),
    })
    .select("id")
    .single();
}

export function deleteEntry(client: Client, id: string) {
  return client.from("time_entries").delete().eq("id", id).select("id").single();
}

/** Elapsed seconds for an entry, anchored to persisted timestamps. */
export function elapsedSeconds(entry: Pick<TimeEntryRow, "started_at" | "ended_at">, now: Date): number {
  const end = entry.ended_at ? new Date(entry.ended_at) : now;
  return Math.max(0, Math.floor((end.getTime() - new Date(entry.started_at).getTime()) / 1000));
}
