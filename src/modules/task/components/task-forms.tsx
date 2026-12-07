"use client";

import { useTranslations } from "next-intl";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ProjectRow } from "@/types/database";
import { createProjectAction, createTaskAction } from "../actions";
import { TASK_PRIORITIES } from "../schemas/task";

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

export function TaskForm({ projects, onDone }: { projects: Pick<ProjectRow, "id" | "name">[]; onDone?: () => void }) {
  const t = useTranslations();
  return (
    <ActionForm action={createTaskAction} submitLabel={t("common.create")} onSuccess={onDone}>
      <Field name="title" label={t("tasks.titleField")}>
        <Input id="title" name="title" required maxLength={200} autoComplete="off" />
      </Field>
      <Field name="description" label={t("common.description")}>
        <Textarea id="description" name="description" rows={3} maxLength={5000} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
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
      </div>
      <Field name="projectId" label={t("tasks.project")}>
        <NativeSelect id="projectId" name="projectId" defaultValue="">
          <option value="">{t("tasks.noProject")}</option>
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
