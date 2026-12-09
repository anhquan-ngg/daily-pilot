"use client";

import { useTranslations } from "next-intl";
import { startTransition, useCallback, useMemo, useOptimistic } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import type { CalendarEventRow } from "@/types/database";
import { rescheduleEventAction } from "../actions";
import { applySchedule, reschedulePayload, type Schedule } from "../utils/drag";

/**
 * Shows a dropped event at its new time immediately and saves it in the background. The optimistic copy lasts until
 * the server re-renders the calendar; on failure it disappears, so the event snaps back, and an error toast is shown.
 */
export function useOptimisticEvents(events: CalendarEventRow[]) {
  const t = useTranslations();
  const router = useRouter();
  const base = useMemo(() => ({ events, pending: [] as string[] }), [events]);
  const [state, applyMove] = useOptimistic(base, (current, moved: CalendarEventRow) => ({
    events: current.events.map((event) => (event.id === moved.id ? moved : event)),
    pending: [...current.pending, moved.id],
  }));

  const reschedule = useCallback(
    (event: CalendarEventRow, schedule: Schedule) => {
      startTransition(async () => {
        applyMove(applySchedule(event, schedule));
        try {
          const result = await rescheduleEventAction(reschedulePayload(event, schedule));
          if (result?.ok) {
            toast.success(t("calendar.rescheduled"));
            return;
          }
          const code = result?.code ?? "unknown";
          toast.error(t(`errors.${code}`));
          if (code === "stale" || code === "not_found") router.refresh();
        } catch {
          toast.error(t("errors.network"));
        }
      });
    },
    [applyMove, router, t],
  );

  const pending = useMemo(() => new Set(state.pending), [state.pending]);
  return { events: state.events, pending, reschedule };
}
