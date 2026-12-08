"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_TIMEZONE } from "@/lib/utils/dates";
import type { CalendarEventRow } from "@/types/database";
import { createEventAction, updateEventAction } from "../actions";
import { EVENT_CATEGORIES } from "../schemas/event";
import { isoToLocalDateTime } from "../services/calendar-service";

export function EventForm({
  defaultDate,
  event,
  timeZone = DEFAULT_TIMEZONE,
  onDone,
}: {
  defaultDate: string;
  event?: CalendarEventRow;
  timeZone?: string;
  onDone?: () => void;
}) {
  const t = useTranslations();
  const isEdit = Boolean(event);
  const [allDay, setAllDay] = useState(event?.all_day ?? false);
  const inputType = allDay ? "date" : "datetime-local";

  const initialStart = event
    ? event.all_day
      ? (event.start_date ?? defaultDate)
      : event.starts_at
        ? isoToLocalDateTime(event.starts_at, timeZone)
        : `${defaultDate}T09:00`
    : `${defaultDate}T09:00`;
  const initialEnd = event
    ? event.all_day
      ? (event.end_date ?? defaultDate)
      : event.ends_at
        ? isoToLocalDateTime(event.ends_at, timeZone)
        : `${defaultDate}T10:00`
    : `${defaultDate}T10:00`;

  const defaultStart =
    event && allDay === event.all_day
      ? initialStart
      : allDay
        ? initialStart.slice(0, 10)
        : `${initialStart.slice(0, 10)}T09:00`;
  const defaultEnd =
    event && allDay === event.all_day
      ? initialEnd
      : allDay
        ? initialEnd.slice(0, 10)
        : `${initialEnd.slice(0, 10)}T10:00`;

  return (
    <ActionForm
      action={isEdit ? updateEventAction : createEventAction}
      submitLabel={isEdit ? t("common.save") : t("common.create")}
      onSuccess={onDone}
    >
      {event ? (
        <>
          <input type="hidden" name="id" value={event.id} />
          <input type="hidden" name="timeZone" value={timeZone} />
          {event.starts_at ? <input type="hidden" name="originalStartsAt" value={event.starts_at} /> : null}
          {event.ends_at ? <input type="hidden" name="originalEndsAt" value={event.ends_at} /> : null}
        </>
      ) : null}
      <Field name="title" label={t("tasks.titleField")}>
        <Input id="title" name="title" required maxLength={200} defaultValue={event?.title} autoComplete="off" />
      </Field>
      <div className="flex items-center gap-2">
        <Checkbox id="allDay" name="allDay" checked={allDay} onCheckedChange={(v) => setAllDay(v === true)} />
        <Label htmlFor="allDay">{t("calendar.allDay")}</Label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2" key={String(allDay)}>
        <Field name="start" label={t("calendar.start")}>
          <Input id="start" name="start" type={inputType} defaultValue={defaultStart} required />
        </Field>
        <Field name="end" label={t("calendar.end")}>
          <Input id="end" name="end" type={inputType} defaultValue={defaultEnd} required />
        </Field>
      </div>
      <Field name="category" label={t("calendar.category")}>
        <NativeSelect id="category" name="category" defaultValue={event?.category ?? "general"}>
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`calendar.categories.${c}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="description" label={t("common.description")}>
        <Input
          id="description"
          name="description"
          maxLength={5000}
          defaultValue={event?.description ?? ""}
          autoComplete="off"
        />
      </Field>
    </ActionForm>
  );
}
