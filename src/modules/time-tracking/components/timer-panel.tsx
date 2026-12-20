"use client";

import { Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { formatDuration } from "@/lib/utils/dates";
import type { ProjectRow, TaskRow, TimeCategory } from "@/types/database";
import { startTimerAction, stopTimerAction } from "../actions";
import { TIME_CATEGORIES } from "../schemas/time-entry";

type Running = {
  id: string;
  started_at: string;
  category: TimeCategory;
  description: string | null;
  task: { title: string } | null;
};

// The elapsed value is recomputed from the persisted start timestamp on every tick,
// so refreshes, suspended tabs and other devices always show the true duration.
function useElapsed(startedAt: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!startedAt) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [startedAt]);
  if (!startedAt || now === null) return 0;
  return Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
}

function RunningTimer({ running }: { running: Running }) {
  const t = useTranslations();
  const elapsed = useElapsed(running.started_at);
  const [state, action, pending] = useActionState(stopTimerAction, null);
  useEffect(() => {
    if (state && !state.ok) toast.error(t(`errors.${state.code}`));
  }, [state, t]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm text-muted-foreground">{t("time.running")}</p>
        <p className="font-mono text-4xl font-bold tabular-nums" role="timer" aria-live="off">
          {formatDuration(elapsed)}
        </p>
        <p className="mt-1 text-sm">
          {t(`time.categories.${running.category}`)}
          {running.task ? ` · ${running.task.title}` : ""}
          {running.description ? ` · ${running.description}` : ""}
        </p>
      </div>
      <form action={action}>
        <Button type="submit" variant="destructive" disabled={pending}>
          <Square className="size-4" />
          {t("time.stopTimer")}
        </Button>
      </form>
    </div>
  );
}

export function TimerPanel({
  running,
  tasks,
  projects,
  pomodoro,
}: {
  running: Running | null;
  tasks: Pick<TaskRow, "id" | "title">[];
  projects: Pick<ProjectRow, "id" | "name">[];
  pomodoro?: { focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number };
}) {
  const t = useTranslations();
  return (
    <Card className={running ? "border-transparent bg-tint-sand text-tint-sand-foreground" : undefined}>
      <CardContent className="space-y-4">
        {pomodoro ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-4 py-2 text-xs text-muted-foreground tabular-nums">
            <span>
              {t("time.pomodoroSummary", {
                focus: pomodoro.focusMinutes,
                shortBreak: pomodoro.shortBreakMinutes,
                longBreak: pomodoro.longBreakMinutes,
              })}
            </span>
            <Link href="/settings" className="font-medium text-brand-ink hover:underline">
              {t("nav.settings")}
            </Link>
          </div>
        ) : null}
        {running ? (
          <RunningTimer running={running} />
        ) : (
          <ActionForm action={startTimerAction} submitLabel={t("time.startTimer")}>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field name="category" label={t("time.activity")}>
                <NativeSelect id="category" name="category" defaultValue="work">
                  {TIME_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`time.categories.${c}`)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field name="taskId" label={t("time.task")}>
                <NativeSelect id="taskId" name="taskId" defaultValue="">
                  <option value="">{t("time.noTask")}</option>
                  {tasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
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
            </div>
            <Field name="description" label={t("common.description")}>
              <Input id="description" name="description" maxLength={500} autoComplete="off" />
            </Field>
          </ActionForm>
        )}
      </CardContent>
    </Card>
  );
}
