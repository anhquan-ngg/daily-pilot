"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { CalendarEventRow } from "@/types/database";
import { groupEventsByDay, type DayLabels } from "../utils/grid";
import { useCalendarBoard } from "./use-calendar-board";

const VISIBLE_PER_DAY = 2;

export function MonthGrid({
  events,
  days,
  month,
  today,
  timeZone,
  dayLabels,
}: {
  events: CalendarEventRow[];
  days: string[];
  /** "YYYY-MM" of the month being shown; other days are padding from the neighbouring months. */
  month: string;
  today: string;
  timeZone: string;
  dayLabels: DayLabels;
}) {
  const t = useTranslations("calendar");
  const hintId = useId();
  const { shown, pending, active, handlers, dialog, gridRef, formatStart } = useCalendarBoard(events, timeZone);
  const byDay = groupEventsByDay(shown, { from: days[0], to: days[days.length - 1] }, timeZone);

  return (
    <>
      <div ref={gridRef} tabIndex={-1} aria-describedby={hintId} className="overflow-hidden rounded-card border bg-card">
        <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-xs font-medium text-muted-foreground">
          {days.slice(0, 7).map((d) => (
            <div key={d} className="py-2">
              {dayLabels[d]?.weekday}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const all = byDay.get(d) ?? [];
            // Keep the event being dragged visible in the cell it is hovering over.
            const list = active
              ? [...all].sort((a, b) => Number(b.id === active.eventId) - Number(a.id === active.eventId))
              : all;
            const inMonth = d.slice(0, 7) === month;
            const isTarget = active?.preview != null && active.target?.day === d;
            return (
              <div
                key={d}
                data-drop-day={d}
                className={cn(
                  "relative min-h-16 border-r border-b p-1.5 text-xs sm:min-h-24",
                  !inMonth && "bg-muted/30 text-muted-foreground",
                  isTarget && "bg-accent ring-2 ring-ring ring-inset",
                )}
              >
                <Link
                  href={{ pathname: "/calendar", query: { view: "day", date: d } }}
                  aria-label={dayLabels[d]?.full}
                  className="absolute inset-0 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                />
                <span
                  className={cn(
                    "pointer-events-none relative inline-flex size-6 items-center justify-center rounded-full tabular-nums",
                    d === today && "bg-primary text-primary-foreground",
                  )}
                >
                  {Number(d.slice(8))}
                </span>
                <ul className="pointer-events-none relative mt-1 hidden space-y-0.5 sm:block">
                  {list.slice(0, VISIBLE_PER_DAY).map((e) => (
                    <li key={`${e.id}-${d}`}>
                      <button
                        type="button"
                        {...handlers(e)}
                        aria-describedby={hintId}
                        aria-busy={pending.has(e.id) || undefined}
                        className={cn(
                          "pointer-events-auto block w-full cursor-grab touch-manipulation truncate rounded-full bg-secondary px-1 text-left text-secondary-foreground select-none [-webkit-touch-callout:none] hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          active?.eventId === e.id && "cursor-grabbing bg-primary text-primary-foreground ring-2 ring-ring",
                          pending.has(e.id) && "cursor-progress opacity-60",
                        )}
                      >
                        {e.all_day ? null : <span className="mr-1 tabular-nums">{formatStart(e)}</span>}
                        {e.title}
                      </button>
                    </li>
                  ))}
                  {list.length > VISIBLE_PER_DAY ? (
                    <li className="px-1 text-muted-foreground">+{list.length - VISIBLE_PER_DAY}</li>
                  ) : null}
                </ul>
                {list.length > 0 ? (
                  <span
                    className="pointer-events-none relative mt-1 block size-1.5 rounded-full bg-brand-ink sm:hidden"
                    aria-label={String(list.length)}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
      <p id={hintId} className="hidden text-xs text-muted-foreground sm:block">
        {t("dragHintMonth")}
      </p>
      {dialog}
    </>
  );
}
