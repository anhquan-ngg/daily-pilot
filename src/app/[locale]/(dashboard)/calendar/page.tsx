import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FormDialog } from "@/components/shared/form-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { todayIn } from "@/lib/utils/dates";
import { cn } from "@/lib/utils";
import { EventForm } from "@/modules/calendar/components/event-form";
import { MonthGrid } from "@/modules/calendar/components/month-grid";
import { TimeGrid } from "@/modules/calendar/components/time-grid";
import { listEvents } from "@/modules/calendar/services/calendar-service";
import {
  daysIn,
  parseCalendarParams,
  shiftDate,
  visibleRange,
  type CalendarView,
  type DayLabels,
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
  const days = daysIn(range);
  const intlLocale = locale === "vi" ? "vi-VN" : "en-US";
  const label = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(intlLocale, { ...options, timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  const dayLabels: DayLabels = Object.fromEntries(
    days.map((d) => [d, { weekday: label(d, { weekday: "short" }), full: label(d, { dateStyle: "full" }) }]),
  );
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
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-1 gap-y-2">
          <Button asChild variant="outline" size="icon" aria-label={tc("previous")}>
            <Link href={nav(shiftDate(date, view, -1))}>
              <ChevronLeft className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={nav(today)}>{tc("today")}</Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label={tc("next")}>
            <Link href={nav(shiftDate(date, view, 1))}>
              <ChevronRight className="size-4" />
            </Link>
          </Button>
          <h2 className="basis-full text-base font-medium capitalize @min-[36rem]/main:ml-2 @min-[36rem]/main:basis-auto tabular-nums">{title}</h2>
        </div>
        <div className="inline-flex rounded-lg border bg-card p-0.5" role="group">
          {VIEWS.map((v) => (
            <Link
              key={v}
              href={nav(date, v)}
              aria-current={view === v ? "true" : undefined}
              className={cn(
                "min-h-8 rounded-md px-3 py-1.5 text-sm",
                view === v ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(v)}
            </Link>
          ))}
        </div>
      </div>

      {view !== "month" && events.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays aria-hidden className="size-4" />
          {t("empty")}
        </p>
      ) : null}
      {view === "month" ? (
        <MonthGrid
          key={range.from}
          events={events}
          days={days}
          month={date.slice(0, 7)}
          today={today}
          timeZone={preferences.timezone}
          dayLabels={dayLabels}
        />
      ) : (
        <TimeGrid
          key={`${view}-${range.from}`}
          events={events}
          days={days}
          today={today}
          timeZone={preferences.timezone}
          dayLabels={dayLabels}
        />
      )}
    </>
  );
}
