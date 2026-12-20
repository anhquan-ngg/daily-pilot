"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ConfirmAction } from "@/components/shared/confirm-delete";
import { FormDialog } from "@/components/shared/form-dialog";
import { Button } from "@/components/ui/button";
import { deleteEventAction } from "../actions";
import type { CalendarEventRow } from "@/types/database";
import { EventForm } from "./event-form";

export function EventRow({ event, timeZone }: { event: CalendarEventRow; timeZone: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const time = event.all_day
    ? t("calendar.allDay")
    : new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { timeStyle: "short", timeZone }).formatRange(
        new Date(event.starts_at as string),
        new Date(event.ends_at as string),
      );
  const defaultDate = event.start_date ?? (event.starts_at ? event.starts_at.slice(0, 10) : "");
  return (
    <li className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{event.title}</p>
        <p className="truncate text-xs text-muted-foreground tabular-nums">
          {time} · {t(`calendar.categories.${event.category}`)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <FormDialog
          trigger={
            <Button variant="ghost" size="icon" aria-label={t("common.edit")} title={t("common.edit")}>
              <Pencil className="size-4" />
            </Button>
          }
          title={t("calendar.edit")}
        >
          {<EventForm defaultDate={defaultDate} event={event} timeZone={timeZone} />}
        </FormDialog>
        <ConfirmAction
          action={deleteEventAction}
          fields={{ id: event.id }}
          title={t("calendar.deleteTitle")}
          body={t("calendar.deleteBody")}
          confirmLabel={t("common.delete")}
          trigger={
            <Button variant="ghost" size="icon" aria-label={t("common.delete")}>
              <Trash2 className="size-4" />
            </Button>
          }
        />
      </div>
    </li>
  );
}
