import { ListChecks, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { NativeSelect } from "@/components/shared/native-select";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { cn } from "@/lib/utils";
import { ProjectForm, TaskForm } from "@/modules/task/components/task-forms";
import { TaskList } from "@/modules/task/components/task-list";
import { taskFilterSchema, TASK_PRIORITIES } from "@/modules/task/schemas/task";
import { listProjects, listTasks } from "@/modules/task/services/task-service";

const VIEWS = ["today", "upcoming", "overdue", "completed", "all"] as const;

export default async function TasksPage({ params, searchParams }: PageProps<"/[locale]/tasks">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("tasks");
  const tc = await getTranslations("common");
  const raw = Object.fromEntries(
    Object.entries(await searchParams)
      .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v] as const)
      .filter(([, v]) => v),
  );
  const parsed = taskFilterSchema.safeParse(raw);
  const filters = parsed.success ? parsed.data : taskFilterSchema.parse({});

  const { client, preferences } = await getAppContext(locale);
  const today = todayIn(preferences.timezone);
  const [tasks, projects] = await Promise.all([listTasks(client, filters, today), listProjects(client)]);

  return (
    <>
      <PageHeader
        title={t("title")}
        actions={
          <>
            <FormDialog trigger={<Button variant="outline">{t("newProject")}</Button>} title={t("newProject")}>
              {<ProjectForm />}
            </FormDialog>
            <FormDialog
              trigger={
                <Button>
                  <Plus className="size-4" />
                  {t("new")}
                </Button>
              }
              title={t("new")}
            >
              {<TaskForm projects={projects} />}
            </FormDialog>
          </>
        }
      />
      <div className="flex flex-wrap gap-1 rounded-lg border bg-card p-0.5 sm:w-fit" role="group">
        {VIEWS.map((view) => (
          <Link
            key={view}
            href={{ pathname: "/tasks", query: { view } }}
            aria-current={filters.view === view ? "true" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm transition-colors",
              filters.view === view
                ? "bg-accent font-semibold text-accent-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(`views.${view}`)}
          </Link>
        ))}
      </div>
      <form method="get" className="grid grid-cols-1 items-end gap-3 @min-[26rem]/main:grid-cols-2 @min-[44rem]/main:grid-cols-4">
        <input type="hidden" name="view" value={filters.view} />
        <Input
          name="q"
          defaultValue={filters.q}
          placeholder={tc("search")}
          aria-label={tc("search")}
          maxLength={100}
          className="h-10 md:h-9"
        />
        <NativeSelect name="priority" defaultValue={filters.priority ?? ""} aria-label={t("priority")}>
          <option value="">
            {t("priority")}: {tc("all")}
          </option>
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {t(`priorities.${p}`)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="projectId" defaultValue={filters.projectId ?? ""} aria-label={t("project")}>
          <option value="">
            {t("project")}: {tc("all")}
          </option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary" size="lg" className="max-md:h-10">
          {tc("filter")}
        </Button>
      </form>
      {tasks.length === 0 ? (
        <EmptyState icon={ListChecks} message={t("empty")} />
      ) : (
        <TaskList tasks={tasks} today={today} projects={projects} />
      )}
    </>
  );
}
