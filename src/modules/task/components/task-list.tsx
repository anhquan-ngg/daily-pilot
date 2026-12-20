"use client";

import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { FormDialog } from "@/components/shared/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ProjectRow } from "@/types/database";
import { deleteTaskAction, setTaskStatusAction } from "../actions";
import type { TaskListItem } from "../services/task-service";
import { TaskForm } from "./task-forms";

const PRIORITY_STYLE: Record<string, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-tint-sand text-tint-sand-foreground",
  high: "bg-warning/20 text-foreground",
  urgent: "bg-destructive/15 text-destructive",
};

export function TaskList({
  tasks,
  today,
  projects,
}: {
  tasks: TaskListItem[];
  today: string;
  projects?: Pick<ProjectRow, "id" | "name">[];
}) {
  const t = useTranslations("tasks");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();

  const toggle = (task: TaskListItem) => {
    const data = new FormData();
    data.set("id", task.id);
    data.set("status", task.status === "completed" ? "todo" : "completed");
    startTransition(async () => {
      await setTaskStatusAction(data);
    });
  };

  const formatDue = (date: string) => {
    const [y, m, d] = date.split("-").map(Number);
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  };

  return (
    <ul className="divide-y rounded-card border bg-card">
      {tasks.map((task) => {
        const done = task.status === "completed";
        const overdue = !done && task.status !== "cancelled" && task.due_on !== null && task.due_on < today;
        return (
          <li key={task.id} className="flex items-center gap-3 px-4 py-3">
            <Button
              variant={done ? "default" : "outline"}
              size="icon"
              disabled={pending}
              onClick={() => toggle(task)}
              aria-label={done ? t("reopen") : t("markDone")}
              title={done ? t("reopen") : t("markDone")}
              className="shrink-0 rounded-full"
            >
              {done ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
            </Button>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "truncate text-sm font-medium",
                  (done || task.status === "cancelled") && "text-muted-foreground line-through",
                )}
              >
                {task.title}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Badge variant="secondary" className={PRIORITY_STYLE[task.priority]}>
                  {t(`priorities.${task.priority}`)}
                </Badge>
                {task.status === "in_progress" ? <Badge variant="outline">{t("statuses.in_progress")}</Badge> : null}
                {task.project ? <Badge className="max-w-full bg-tint-lavender text-tint-lavender-foreground"><span className="truncate">{task.project.name}</span></Badge> : null}
                {task.due_on ? (
                  <span className={cn(overdue && "font-medium text-destructive")}>
                    {overdue ? `${t("overdue")} Â· ` : ""}
                    {formatDue(task.due_on)}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              {projects ? (
                <FormDialog
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={tc("edit")} title={tc("edit")}>
                      <Pencil className="size-4" />
                    </Button>
                  }
                  title={t("edit")}
                >
                  {<TaskForm projects={projects} task={task} />}
                </FormDialog>
              ) : null}
              <ConfirmAction
                action={deleteTaskAction}
                fields={{ id: task.id }}
                title={t("deleteTitle")}
                body={t("deleteBody")}
                confirmLabel={tc("delete")}
                trigger={
                  <Button variant="ghost" size="icon" aria-label={tc("delete")}>
                    <Trash2 className="size-4" />
                  </Button>
                }
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
