"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { CalendarEventRow } from "@/types/database";
import { DAY_MINUTES, layoutDay } from "../utils/drag";
import { groupEventsByDay, type DayLabels } from "../utils/grid";
import { useCalendarBoard } from "./use-calendar-board";

const HOUR_PX = 48;
const MINUTE_PX = HOUR_PX / 60;
const MIN_EVENT_PX = 20;
const DEFAULT_SCROLL_MINUTE = 7 * 60;
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
// Rows above the scrolling area reserve the same scrollbar gutter so their columns line up with the time grid.
const GUTTER = "overflow-y-hidden [scrollbar-gutter:stable]";

/** Day and week views: an all-day row above a 24-hour grid. Events move by dragging and change their end by dragging the bottom edge. */
export function TimeGrid({
  events,
  days,
  today,
  timeZone,
  dayLabels,
}: {
  events: CalendarEventRow[];
  days: string[];
  today: string;
  timeZone: string;
  dayLabels: DayLabels;
}) {
  const t = useTranslations("calendar");
  const hintId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { shown, pending, active, handlers, dialog, gridRef, formatTime } = useCalendarBoard(
    events,
    timeZone,
    scrollRef,
  );
  const range = { from: days[0], to: days[days.length - 1] };
  const allDayByDay = groupEventsByDay(
    shown.filter((event) => event.all_day),
    range,
    timeZone,
  );
  const segmentsByDay = new Map(days.map((day) => [day, layoutDay(shown, day, timeZone, MIN_EVENT_PX / MINUTE_PX)]));
  const columns = { gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` };
  const isWeek = days.length > 1;
  const weekWidth = isWeek ? "min-w-[42rem]" : undefined;
  const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

  // Open on the earliest event of the visible days, or the start of a typical working day.
  const firstDay = days[0];
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const starts = days.flatMap((day) =>
      (segmentsByDay.get(day) ?? []).filter((segment) => segment.isStart).map((segment) => segment.startMinute),
    );
    const minute = Math.min(DEFAULT_SCROLL_MINUTE, ...starts);
    container.scrollTop = Math.max(0, (minute - 30) * MINUTE_PX);
    // Only when the visible period changes, not after every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstDay, days.length]);

  return (
    <>
      <div
        ref={gridRef}
        tabIndex={isWeek ? 0 : -1}
        role={isWeek ? "region" : undefined}
        aria-label={isWeek ? t("week") : undefined}
        aria-describedby={hintId}
        className="overflow-x-auto rounded-card border bg-card"
      >
        <div className={cn("grid border-b bg-muted/50 text-xs tabular-nums", GUTTER, weekWidth)} style={columns}>
          <div />
          {days.map((day) => {
            const label = (
              <>
                <span className="block text-muted-foreground">{dayLabels[day]?.weekday}</span>
                <span
                  className={cn(
                    "mx-auto mt-0.5 inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold",
                    day === today && "bg-primary text-primary-foreground",
                  )}
                >
                  {Number(day.slice(8))}
                </span>
              </>
            );
            return (
              <div key={day} className="border-l py-1.5 text-center">
                {isWeek ? (
                  <Link
                    href={{ pathname: "/calendar", query: { view: "day", date: day } }}
                    aria-label={dayLabels[day]?.full}
                    className="block rounded-md hover:bg-muted"
                  >
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </div>
            );
          })}
        </div>

        <div className={cn("grid border-b", GUTTER, weekWidth)} style={columns}>
          <div className="flex items-start justify-end px-1.5 py-1.5 text-[11px] text-muted-foreground">
            {t("allDay")}
          </div>
          {days.map((day) => {
            const list = allDayByDay.get(day) ?? [];
            const isTarget = active?.preview != null && active.target?.day === day && active.target.minute === null;
            return (
              <div
                key={day}
                data-drop-day={day}
                className={cn("min-h-9 space-y-0.5 border-l p-1", isTarget && "bg-accent ring-2 ring-ring ring-inset")}
              >
                {list.map((event) => (
                  <button
                    key={`${event.id}-${day}`}
                    type="button"
                    {...handlers(event)}
                    aria-describedby={hintId}
                    aria-busy={pending.has(event.id) || undefined}
                    className={cn(
                      "block w-full cursor-grab touch-manipulation truncate rounded-full bg-secondary px-1.5 py-0.5 text-left text-xs text-secondary-foreground select-none [-webkit-touch-callout:none] hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      active?.eventId === event.id && "cursor-grabbing bg-primary text-primary-foreground ring-2 ring-ring",
                      pending.has(event.id) && "cursor-progress opacity-60",
                    )}
                  >
                    {event.title}
                  </button>
                ))}
              </div>
            );
          })}
        </div>

        <div
          ref={scrollRef}
          className={cn("relative max-h-[65dvh] overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]", weekWidth)}
        >
          <div className="relative grid" style={{ ...columns, height: DAY_MINUTES * MINUTE_PX }}>
            <div aria-hidden className="pointer-events-none absolute inset-0">
              {HOURS.map((hour) => (
                <div key={hour} className="border-b border-border/60" style={{ height: HOUR_PX }} />
              ))}
            </div>
            <div aria-hidden className="relative">
              {HOURS.slice(1).map((hour) => (
                <span
                  key={hour}
                  className="absolute right-1.5 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums"
                  style={{ top: hour * HOUR_PX }}
                >
                  {hourLabel(hour)}
                </span>
              ))}
            </div>
            {days.map((day) => {
              const isTarget = active?.preview != null && active.target?.day === day && active.target.minute !== null;
              return (
                <div
                  key={day}
                  data-drop-day={day}
                  data-drop-minutes=""
                  className={cn("relative border-l", day === today && "bg-primary/[0.03]", isTarget && "bg-accent/60")}
                >
                  {(segmentsByDay.get(day) ?? []).map((segment) => {
                    const { event } = segment;
                    const dragging = active?.eventId === event.id;
                    const busy = pending.has(event.id);
                    const height = (segment.endMinute - segment.startMinute) * MINUTE_PX;
                    return (
                      <button
                        key={event.id}
                        type="button"
                        {...handlers(event)}
                        aria-describedby={hintId}
                        aria-busy={busy || undefined}
                        className={cn(
                          "absolute cursor-grab touch-manipulation overflow-hidden rounded-md border-l-[3px] border-brand-ink bg-accent px-1.5 py-0.5 text-left text-xs text-accent-foreground select-none [-webkit-touch-callout:none] hover:brightness-95 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          !segment.isStart && "rounded-t-none",
                          !segment.isEnd && "rounded-b-none",
                          dragging && "z-20 cursor-grabbing ring-2 ring-ring",
                          busy && "cursor-progress opacity-60",
                        )}
                        style={{
                          top: segment.startMinute * MINUTE_PX,
                          height,
                          left: `calc(${(segment.column / segment.columns) * 100}% + 2px)`,
                          width: `calc(${100 / segment.columns}% - 4px)`,
                        }}
                      >
                        <span className="block truncate font-medium">{event.title}</span>
                        {height >= 36 ? (
                          <span className="block truncate tabular-nums">{formatTime(event)}</span>
                        ) : null}
                        {segment.isEnd ? (
                          <span
                            aria-hidden
                            data-resize-handle=""
                            className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                            onPointerDown={handlers(event, "resize").onPointerDown}
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {t("dragHint")}
      </p>
      {dialog}
    </>
  );
}
