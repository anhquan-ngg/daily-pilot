import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, ProjectRow, TaskRow } from "@/types/database";
import type { TaskFilters, TaskFormValues } from "../schemas/task";
import { escapeSearchTerm } from "@/modules/transaction/services/transaction-service";

type Client = SupabaseClient<Database>;

export type TaskListItem = TaskRow & { project: { name: string; color: string | null } | null };

const OPEN_STATUSES: TaskRow["status"][] = ["todo", "in_progress"];

export async function listTasks(client: Client, filters: TaskFilters, today: string) {
  let query = client
    .from("tasks")
    .select("*, project:projects(name, color)")
    .order("due_on", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);

  switch (filters.view) {
    case "today":
      query = query.in("status", OPEN_STATUSES).lte("due_on", today);
      break;
    case "upcoming":
      query = query.in("status", OPEN_STATUSES).or(`due_on.gt.${today},due_on.is.null`);
      break;
    case "overdue":
      query = query.in("status", OPEN_STATUSES).lt("due_on", today);
      break;
    case "completed":
      query = client
        .from("tasks")
        .select("*, project:projects(name, color)")
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(200);
      break;
    case "all":
      break;
  }
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.projectId) query = query.eq("project_id", filters.projectId);
  if (filters.q) {
    const term = escapeSearchTerm(filters.q);
    query = query.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data as unknown as TaskListItem[];
}

export async function listProjects(client: Client): Promise<ProjectRow[]> {
  const { data, error } = await client.from("projects").select("*").is("archived_at", null).order("name");
  if (error) throw error;
  return data;
}

export function createTask(client: Client, userId: string, values: TaskFormValues) {
  return client
    .from("tasks")
    .insert({
      user_id: userId,
      title: values.title,
      description: values.description ?? null,
      priority: values.priority,
      status: values.status,
      due_on: values.dueOn ?? null,
      project_id: values.projectId ?? null,
    })
    .select("id")
    .single();
}

export function updateTask(client: Client, id: string, values: TaskFormValues) {
  return client
    .from("tasks")
    .update({
      title: values.title,
      description: values.description ?? null,
      priority: values.priority,
      status: values.status,
      due_on: values.dueOn ?? null,
      project_id: values.projectId ?? null,
    })
    .eq("id", id)
    .select("id")
    .single();
}

export function setTaskStatus(client: Client, id: string, status: TaskRow["status"]) {
  return client.from("tasks").update({ status }).eq("id", id).select("id").single();
}

export function deleteTask(client: Client, id: string) {
  return client.from("tasks").delete().eq("id", id).select("id").single();
}

export function createProject(client: Client, userId: string, name: string) {
  return client.from("projects").insert({ user_id: userId, name }).select("id").single();
}
