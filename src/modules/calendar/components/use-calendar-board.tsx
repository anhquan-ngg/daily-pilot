"use client";

import { useLocale } from "next-intl";
import { useCallback, useMemo, type MouseEvent, type PointerEvent, type RefObject } from "react";
import type { CalendarEventRow } from "@/types/database";
import { isoToLocalDateTime } from "../services/calendar-service";
import { applySchedule, formatClock, type DragKind } from "../utils/drag";
import { useCalendarDrag } from "./use-calendar-drag";
import { useEventDialog } from "./event-dialog";
import { useOptimisticEvents } from "./use-optimistic-events";

/** Everything a calendar grid needs: optimistic events with the live drag preview applied, drag handlers and the edit dialog. */
export function useCalendarBoard(
  events: CalendarEventRow[],
  timeZone: string,
  scrollRef?: RefObject<HTMLElement | null>,
) {
  const locale = useLocale();
  const { events: saved, pending, reschedule } = useOptimisticEvents(events);
  const { active, begin, isDragClick } = useCalendarDrag({ timeZone, onDrop: reschedule, scrollRef });
  const { openEvent, dialog } = useEventDialog(saved, timeZone);

  const shown = useMemo(() => {
    if (!active?.preview) return saved;
    const preview = active.preview;
    return saved.map((event) => (event.id === active.eventId ? applySchedule(event, preview) : event));
  }, [saved, active]);

  const handlers = useCallback(
    (event: CalendarEventRow, kind: DragKind = "move") => ({
      onPointerDown: (pointer: PointerEvent) => {
        if (!pending.has(event.id)) begin(pointer, event, kind);
      },
      onClick: (click: MouseEvent) => {
        click.stopPropagation();
        if (!isDragClick()) openEvent(event);
      },
    }),
    [begin, isDragClick, openEvent, pending],
  );

  const formatStart = useCallback(
    (event: CalendarEventRow) =>
      event.starts_at ? formatClock(isoToLocalDateTime(event.starts_at, timeZone), locale) : "",
    [locale, timeZone],
  );
  const formatTime = useCallback(
    (event: CalendarEventRow) =>
      event.starts_at && event.ends_at
        ? `${formatStart(event)} – ${formatClock(isoToLocalDateTime(event.ends_at, timeZone), locale)}`
        : "",
    [formatStart, locale, timeZone],
  );

  return { shown, pending, active, handlers, dialog, formatTime, formatStart };
}
