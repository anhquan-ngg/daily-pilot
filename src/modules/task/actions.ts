"use server";

import { z } from "zod";
import { formDataToObject, runAuthed, type FormState } from "@/lib/auth/action";
import { uuidSchema } from "@/lib/validation/common";
import { projectFormSchema, taskFormSchema, TASK_STATUSES } from "./schemas/task";
import { createProject, createTask, deleteTask, setTaskStatus, updateTask } from "./services/task-service";

export async function createTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(taskFormSchema, formDataToObject(formData), ({ client, user }, values) =>
    createTask(client, user.id, values),
  );
}

export async function updateTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const schema = taskFormSchema.safeExtend({ id: uuidSchema });
  return runAuthed(schema, formDataToObject(formData), ({ client }, { id, ...values }) =>
    updateTask(client, id, values),
  );
}

export async function setTaskStatusAction(formData: FormData): Promise<void> {
  await runAuthed(
    z.object({ id: uuidSchema, status: z.enum(TASK_STATUSES) }),
    formDataToObject(formData),
    ({ client }, { id, status }) => setTaskStatus(client, id, status),
  );
}

export async function deleteTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(z.object({ id: uuidSchema }), formDataToObject(formData), ({ client }, { id }) =>
    deleteTask(client, id),
  );
}

export async function createProjectAction(_prev: FormState, formData: FormData): Promise<FormState> {
  return runAuthed(projectFormSchema, formDataToObject(formData), ({ client, user }, { name }) =>
    createProject(client, user.id, name),
  );
}
