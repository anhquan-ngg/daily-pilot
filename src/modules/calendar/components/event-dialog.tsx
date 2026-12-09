"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Fragment, useCallback, useState, type RefObject } from "react";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { FormDialog } from "@/components/shared/form-dialog";
import { Button } from "@/components/ui/button";
import type { CalendarEventRow } from "@/types/database";
import { deleteEventAction } from "../actions";
import { isoToLocalDateTime } from "../utils/date-time";
import { EventForm } from "./event-form";

/** One edit/delete dialog shared by every event on a calendar grid. */
export function useEventDialog(events: CalendarEventRow[], timeZone: string, gridRef: RefObject<HTMLElement | null>) {
  const t = useTranslations();
  const [session, setSession] = useState<{
    key: number;
    open: boolean;
    selected: CalendarEventRow;
    opener: HTMLElement;
  } | null>(null);
  const selected = session?.selected;
  const event = selected ? (events.find((candidate) => candidate.id === selected.id) ?? selected) : null;
  const sessionKey = session?.key;

  const openEvent = useCallback((target: CalendarEventRow, opener: HTMLElement) => {
    setSession((current) => ({ key: (current?.key ?? 0) + 1, open: true, selected: target, opener }));
  }, []);
  const close = useCallback(() => {
    setSession((current) => (current?.open && current.key === sessionKey ? { ...current, open: false } : current));
  }, [sessionKey]);

  const defaultDate = event
    ? (event.start_date ?? (event.starts_at ? isoToLocalDateTime(event.starts_at, timeZone).slice(0, 10) : ""))
    : "";

  const dialog = (
    <FormDialog
      open={session?.open ?? false}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      onCloseAutoFocus={(focusEvent) => {
        focusEvent.preventDefault();
        session?.opener.focus({ preventScroll: true });
        if (document.activeElement !== session?.opener) gridRef.current?.focus({ preventScroll: true });
      }}
      title={t("calendar.edit")}
    >
      {event ? (
        <Fragment key={sessionKey}>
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
        </Fragment>
      ) : null}
    </FormDialog>
  );

  return { openEvent, dialog };
}
