"use client";

import { useTranslations } from "next-intl";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectRow } from "@/types/database";
import { createProjectAction, createTaskAction, updateTaskAction } from "../actions";
import { TASK_PRIORITIES, TASK_STATUSES } from "../schemas/task";
import type { TaskListItem } from "../services/task-service";

export function QuickTaskForm({ onDone }: { onDone?: () => void }) {
  const t = useTranslations();
  return (
    <ActionForm action={createTaskAction} submitLabel={t("common.add")} onSuccess={onDone}>
      <Field name="title" label={t("tasks.titleField")}>
        <Input id="title" name="title" required maxLength={200} autoComplete="off" />
      </Field>
      <Field name="dueOn" label={t("tasks.dueOn")}>
        <Input id="dueOn" name="dueOn" type="date" />
      </Field>
      <Field name="priority" label={t("tasks.priority")}>
        <NativeSelect id="priority" name="priority" defaultValue="medium">
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {t(`tasks.priorities.${p}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </ActionForm>
  );
}

export function TaskForm({
  projects,
  task,
  onDone,
}: {
  projects: Pick<ProjectRow, "id" | "name">[];
  task?: TaskListItem;
  onDone?: () => void;
}) {
  const t = useTranslations();
  const isEdit = Boolean(task);
  return (
    <ActionForm
      action={isEdit ? updateTaskAction : createTaskAction}
      submitLabel={isEdit ? t("common.save") : t("common.create")}
      onSuccess={onDone}
    >
      {task ? <input type="hidden" name="id" value={task.id} /> : null}
      <Field name="title" label={t("tasks.titleField")}>
        <Input id="title" name="title" required maxLength={200} defaultValue={task?.title} autoComplete="off" />
      </Field>
      <Field name="description" label={t("common.description")}>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={5000}
          defaultValue={task?.description ?? ""}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="dueOn" label={t("tasks.dueOn")}>
          <Input id="dueOn" name="dueOn" type="date" defaultValue={task?.due_on ?? ""} />
        </Field>
        <Field name="priority" label={t("tasks.priority")}>
          <NativeSelect id="priority" name="priority" defaultValue={task?.priority ?? "medium"}>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`tasks.priorities.${p}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      {isEdit ? (
        <Field name="status" label={t("tasks.status")}>
          <NativeSelect id="status" name="status" defaultValue={task?.status ?? "todo"}>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`tasks.statuses.${s}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}
      <Field name="projectId" label={t("tasks.project")}>
        <NativeSelect id="projectId" name="projectId" defaultValue={task?.project_id ?? ""}>
          <option value="">{t("tasks.noProject")}</option>
          {task?.project_id && task.project && !projects.some((p) => p.id === task.project_id) ? (
            <option value={task.project_id}>{task.project.name}</option>
          ) : null}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </ActionForm>
  );
}

export function ProjectForm({ onDone }: { onDone?: () => void }) {
  const t = useTranslations();
  return (
    <ActionForm action={createProjectAction} submitLabel={t("common.create")} onSuccess={onDone}>
      <Field name="name" label={t("common.name")}>
        <Input id="name" name="name" required maxLength={80} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}
