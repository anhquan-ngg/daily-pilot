import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { FormDialog } from "@/components/shared/form-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { cn } from "@/lib/utils";
import { EventRow } from "@/modules/calendar/components/event-chip";
import { EventForm } from "@/modules/calendar/components/event-form";
import { listEvents } from "@/modules/calendar/services/calendar-service";
import {
  daysIn,
  groupEventsByDay,
  parseCalendarParams,
  shiftDate,
  visibleRange,
  type CalendarView,
} from "@/modules/calendar/utils/grid";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const VIEWS: CalendarView[] = ["day", "week", "month"];

export default async function CalendarPage({ params, searchParams }: PageProps<"/[locale]/calendar">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("calendar");
  const tc = await getTranslations("common");
  const { client, preferences } = await getAppContext(locale);
  const today = todayIn(preferences.timezone);
  const { view, date } = parseCalendarParams({ view: first(sp.view), date: first(sp.date) }, today);
  const range = visibleRange(date, view, preferences.week_starts_on);
  const events = await listEvents(client, range, preferences.timezone);
  const byDay = groupEventsByDay(events, range, preferences.timezone);
  const days = daysIn(range);
  const intlLocale = locale === "vi" ? "vi-VN" : "en-US";
  const label = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale, { ...options, timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  const title =
    view === "month"
      ? label(date, { month: "long", year: "numeric" })
      : view === "week"
        ? `${label(range.from, { dateStyle: "medium" })} – ${label(range.to, { dateStyle: "medium" })}`
        : label(date, { dateStyle: "full" });
  const nav = (target: string, v: CalendarView = view) => ({
    pathname: "/calendar" as const,
    query: { view: v, date: target },
  });

  return (
    <>
      <PageHeader
        title={t("title")}
        actions={
          <FormDialog
            trigger={
              <Button>
                <Plus className="size-4" />
                {t("new")}
              </Button>
            }
            title={t("new")}
          >
            {<EventForm defaultDate={date} />}
          </FormDialog>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label={tc("previous")}>
            <Link href={nav(shiftDate(date, view, -1))}>
              <ChevronLeft className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={nav(today)}>{tc("today")}</Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label={tc("next")}>
            <Link href={nav(shiftDate(date, view, 1))}>
              <ChevronRight className="size-4" />
            </Link>
          </Button>
          <h2 className="ml-2 text-lg font-semibold capitalize">{title}</h2>
        </div>
        <div className="inline-flex rounded-lg border bg-card p-0.5" role="group">
          {VIEWS.map((v) => (
            <Link
              key={v}
              href={nav(date, v)}
              aria-current={view === v ? "true" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-sm",
                view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(v)}
            </Link>
          ))}
        </div>
      </div>

      {view === "month" ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-xs font-medium text-muted-foreground">
            {days.slice(0, 7).map((d) => (
              <div key={d} className="py-2">
                {label(d, { weekday: "short" })}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const inMonth = d.slice(0, 7) === date.slice(0, 7);
              return (
                <Link
                  key={d}
                  href={nav(d, "day")}
                  className={cn(
                    "min-h-16 border-r border-b p-1.5 text-xs hover:bg-muted/50 sm:min-h-24",
                    !inMonth && "bg-muted/30 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full",
                      d === today && "bg-primary text-primary-foreground",
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <ul className="mt-1 hidden space-y-0.5 sm:block">
                    {list.slice(0, 2).map((e) => (
                      <li key={`${e.id}-${d}`} className="truncate rounded bg-primary/10 px-1 text-primary">
                        {e.title}
                      </li>
                    ))}
                    {list.length > 2 ? <li className="px-1 text-muted-foreground">+{list.length - 2}</li> : null}
                  </ul>
                  {list.length > 0 ? (
                    <span
                      className="mt-1 block size-1.5 rounded-full bg-primary sm:hidden"
                      aria-label={String(list.length)}
                    />
                  ) : null}
                </Link>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {days.map((d) => {
            const list = byDay.get(d) ?? [];
            return (
              <section key={d} aria-label={label(d, { dateStyle: "full" })}>
                {view === "week" ? (
                  <h3 className={cn("mb-2 text-sm font-medium", d === today && "text-primary")}>
                    {label(d, { weekday: "long", day: "numeric", month: "short" })}
                  </h3>
                ) : null}
                {list.length === 0 ? (
                  view === "day" ? (
                    <EmptyState icon={CalendarDays} message={t("empty")} />
                  ) : (
                    <p className="text-sm text-muted-foreground">—</p>
                  )
                ) : (
                  <ul className="space-y-2">
                    {list.map((e) => (
                      <EventRow key={`${e.id}-${d}`} event={e} timeZone={preferences.timezone} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
