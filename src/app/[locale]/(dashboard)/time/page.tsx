import { Timer } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { RangeFilter } from "@/components/shared/range-filter";
import { Button } from "@/components/ui/button";
import { getAppContext } from "@/lib/auth/context";
import { formatDuration, parseRange } from "@/lib/utils/dates";
import { listProjects, listTasks } from "@/modules/task/services/task-service";
import { EntryList } from "@/modules/time-tracking/components/entry-list";
import { ManualEntryForm } from "@/modules/time-tracking/components/manual-entry-form";
import { TimerPanel } from "@/modules/time-tracking/components/timer-panel";
import { getRunningEntry, listEntries } from "@/modules/time-tracking/services/time-service";
import { getTimeBreakdown } from "@/modules/analytics/services/analytics-service";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function TimePage({ params, searchParams }: PageProps<"/[locale]/time">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("time");
  const { client, preferences } = await getAppContext(locale);
  const weekStart = preferences.week_starts_on as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  const { preset, range } = parseRange(
    { range: first(sp.range) ?? "today", from: first(sp.from), to: first(sp.to) },
    preferences.timezone,
    weekStart,
  );

  const [running, entries, tasks, projects, breakdown] = await Promise.all([
    getRunningEntry(client),
    listEntries(client, range, preferences.timezone),
    listTasks(client, { view: "all" }, range.to),
    listProjects(client),
    getTimeBreakdown(client, range, preferences.timezone),
  ]);

  return (
    <>
      <PageHeader
        title={t("title")}
        actions={
          <FormDialog trigger={<Button variant="outline">{t("manual")}</Button>} title={t("manual")}>
            {<ManualEntryForm />}
          </FormDialog>
        }
      />
      <TimerPanel
        running={running}
        tasks={tasks
          .filter((x) => x.status !== "completed" && x.status !== "cancelled")
          .map(({ id, title }) => ({ id, title }))}
        projects={projects}
        pomodoro={{
          focusMinutes: preferences.focus_minutes,
          shortBreakMinutes: preferences.short_break_minutes,
          longBreakMinutes: preferences.long_break_minutes,
        }}
      />
      <RangeFilter preset={preset} range={range} />
      <p className="text-sm text-muted-foreground">
        {t("totalTracked")}:{" "}
        <span className="font-mono font-medium text-foreground">{formatDuration(breakdown.totalSeconds)}</span>
      </p>
      <h2 className="text-lg font-semibold">{t("history")}</h2>
      {entries.length === 0 ? (
        <EmptyState icon={Timer} message={t("emptyHistory")} />
      ) : (
        <EntryList entries={entries} timeZone={preferences.timezone} />
      )}
    </>
  );
}
