"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { FormDialog } from "@/components/shared/form-dialog";
import { Button } from "@/components/ui/button";
import type { CalendarEventRow } from "@/types/database";
import { deleteEventAction } from "../actions";
import { isoToLocalDateTime } from "../services/calendar-service";
import { EventForm } from "./event-form";

/** One edit/delete dialog shared by every event on a calendar grid. */
export function useEventDialog(events: CalendarEventRow[], timeZone: string) {
  const t = useTranslations();
  const [selected, setSelected] = useState<CalendarEventRow | null>(null);
  const [open, setOpen] = useState(false);
  // The live row when it is still listed; the clicked copy while the dialog closes after a delete.
  const event = selected ? (events.find((candidate) => candidate.id === selected.id) ?? selected) : null;

  const openEvent = useCallback((target: CalendarEventRow) => {
    setSelected(target);
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);

  const defaultDate = event
    ? (event.start_date ?? (event.starts_at ? isoToLocalDateTime(event.starts_at, timeZone).slice(0, 10) : ""))
    : "";

  const dialog = (
    <FormDialog open={open && event !== null} onOpenChange={setOpen} title={t("calendar.edit")}>
      {event ? (
        <>
          <EventForm
            key={`${event.id}-${event.updated_at}`}
            defaultDate={defaultDate}
            event={event}
            timeZone={timeZone}
          />
          <div className="mt-4 border-t pt-4">
            <ConfirmAction
              action={deleteEventAction}
              fields={{ id: event.id }}
              title={t("calendar.deleteTitle")}
              body={t("calendar.deleteBody")}
              confirmLabel={t("common.delete")}
              onSuccess={close}
              trigger={
                <Button variant="ghost" className="text-destructive hover:text-destructive">
                  <Trash2 className="size-4" />
                  {t("common.delete")}
                </Button>
              }
            />
          </div>
        </>
      ) : null}
    </FormDialog>
  );

  return { openEvent, dialog };
}
