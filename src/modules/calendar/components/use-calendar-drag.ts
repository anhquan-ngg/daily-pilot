"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import type { CalendarEventRow } from "@/types/database";
import { DAY_MINUTES, resolveDrag, type DragKind, type DropTarget, type Schedule } from "../utils/drag";

const MOUSE_THRESHOLD_PX = 4;
const TOUCH_SLOP_PX = 8;
const LONG_PRESS_MS = 300;
const EDGE_PX = 48;
const MAX_SCROLL_STEP_PX = 16;

export type ActiveDrag = { eventId: string; kind: DragKind; target: DropTarget | null; preview: Schedule | null };

/** Finds the drop target under a viewport point: an element with `data-drop-day`, plus `data-drop-minutes` for a time column. */
export function dropTargetAt(x: number, y: number): DropTarget | null {
  for (const element of document.elementsFromPoint(x, y)) {
    if (!(element instanceof HTMLElement) || !element.dataset.dropDay) continue;
    if (element.dataset.dropMinutes === undefined) return { day: element.dataset.dropDay, minute: null };
    const rect = element.getBoundingClientRect();
    const ratio = rect.height > 0 ? (y - rect.top) / rect.height : 0;
    return { day: element.dataset.dropDay, minute: Math.min(DAY_MINUTES, Math.max(0, ratio * DAY_MINUTES)) };
  }
  return null;
}

const sameDrag = (a: ActiveDrag, b: ActiveDrag) =>
  a.eventId === b.eventId &&
  a.kind === b.kind &&
  a.target?.day === b.target?.day &&
  JSON.stringify(a.preview) === JSON.stringify(b.preview);

type Session = { cleanup: () => void };

/**
 * Pointer-based dragging for calendar events. A mouse or pen drag starts after a few pixels of movement; a touch drag
 * starts after a long press so a normal swipe still scrolls. Escape cancels. While dragging, the pointer position is
 * resolved to a new schedule on every move; `onDrop` receives it on release when it differs from the current one.
 */
export function useCalendarDrag({
  timeZone,
  onDrop,
  scrollRef,
}: {
  timeZone: string;
  onDrop: (event: CalendarEventRow, schedule: Schedule) => void;
  scrollRef?: RefObject<HTMLElement | null>;
}) {
  const [active, setActive] = useState<ActiveDrag | null>(null);
  const session = useRef<Session | null>(null);
  const ignoreClick = useRef(false);
  const latest = useRef({ timeZone, onDrop, scrollRef });
  useEffect(() => {
    latest.current = { timeZone, onDrop, scrollRef };
  });
  useEffect(() => () => session.current?.cleanup(), []);

  const begin = useCallback((pointer: ReactPointerEvent, event: CalendarEventRow, kind: DragKind) => {
    if (session.current) return;
    if (pointer.pointerType === "mouse" && pointer.button !== 0) return;
    const origin = dropTargetAt(pointer.clientX, pointer.clientY);
    if (!origin) return;
    pointer.stopPropagation();

    const touch = pointer.pointerType === "touch";
    const pointerId = pointer.pointerId;
    const start = { x: pointer.clientX, y: pointer.clientY };
    const position = { ...start };
    let started = false;
    let cancelled = false;
    let preview: Schedule | null = null;
    let frame = 0;
    let timer = 0;
    let bodyStyle: { userSelect: string; cursor: string } | null = null;

    const restoreBody = () => {
      if (!bodyStyle) return;
      document.body.style.userSelect = bodyStyle.userSelect;
      document.body.style.cursor = bodyStyle.cursor;
      bodyStyle = null;
    };

    const update = () => {
      const target = dropTargetAt(position.x, position.y);
      preview = target ? resolveDrag(event, kind, origin, target, latest.current.timeZone) : null;
      const next: ActiveDrag = { eventId: event.id, kind, target, preview };
      setActive((current) => (current && sameDrag(current, next) ? current : next));
    };

    const autoScroll = () => {
      frame = requestAnimationFrame(autoScroll);
      const container = latest.current.scrollRef?.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const above = rect.top + EDGE_PX - position.y;
      const below = position.y - (rect.bottom - EDGE_PX);
      const depth = above > 0 ? -above : below > 0 ? below : 0;
      if (depth === 0) return;
      const step =
        Math.sign(depth) * Math.min(MAX_SCROLL_STEP_PX, Math.ceil((Math.abs(depth) / EDGE_PX) * MAX_SCROLL_STEP_PX));
      const before = container.scrollTop;
      container.scrollTop += step;
      if (container.scrollTop !== before) update();
    };

    const activate = () => {
      started = true;
      bodyStyle = { userSelect: document.body.style.userSelect, cursor: document.body.style.cursor };
      document.body.style.userSelect = "none";
      document.body.style.cursor = kind === "resize" ? "ns-resize" : "grabbing";
      update();
      frame = requestAnimationFrame(autoScroll);
    };

    const cleanup = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      restoreBody();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("contextmenu", onContextMenu);
      if (session.current?.cleanup === cleanup) session.current = null;
    };

    const finish = (commit: boolean) => {
      cleanup();
      if (!started) return;
      // The click that follows pointerup belongs to the drag, not to the event's "open" action.
      ignoreClick.current = true;
      window.setTimeout(() => {
        ignoreClick.current = false;
      }, 0);
      setActive(null);
      if (commit && !cancelled && preview) latest.current.onDrop(event, preview);
    };

    function onMove(move: PointerEvent) {
      if (move.pointerId !== pointerId) return;
      position.x = move.clientX;
      position.y = move.clientY;
      if (cancelled) return;
      if (started) return update();
      const distance = Math.hypot(position.x - start.x, position.y - start.y);
      if (touch && distance > TOUCH_SLOP_PX) cleanup();
      else if (!touch && distance > MOUSE_THRESHOLD_PX) activate();
    }
    function onUp(up: PointerEvent) {
      if (up.pointerId === pointerId) finish(true);
    }
    function onCancel(cancel: PointerEvent) {
      if (cancel.pointerId === pointerId) finish(false);
    }
    function onKeyDown(key: KeyboardEvent) {
      if (key.key !== "Escape" || !started || cancelled) return;
      key.preventDefault();
      cancelled = true;
      preview = null;
      cancelAnimationFrame(frame);
      restoreBody();
      setActive(null);
    }
    function onTouchMove(move: TouchEvent) {
      if (started) move.preventDefault();
    }
    function onContextMenu(menu: Event) {
      if (touch) menu.preventDefault();
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("contextmenu", onContextMenu);
    if (touch) timer = window.setTimeout(activate, LONG_PRESS_MS);
    session.current = { cleanup };
  }, []);

  /** True for the click that ends a drag, so the event's click handler can skip it. */
  const isDragClick = useCallback(() => ignoreClick.current, []);

  return { active, begin, isDragClick };
}
