"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createEventAction } from "../actions";
import { EVENT_CATEGORIES } from "../schemas/event";

export function EventForm({ defaultDate, onDone }: { defaultDate: string; onDone?: () => void }) {
  const t = useTranslations();
  const [allDay, setAllDay] = useState(false);
  const inputType = allDay ? "date" : "datetime-local";
  const defaultStart = allDay ? defaultDate : `${defaultDate}T09:00`;
  const defaultEnd = allDay ? defaultDate : `${defaultDate}T10:00`;

  return (
    <ActionForm action={createEventAction} submitLabel={t("common.create")} onSuccess={onDone}>
      <Field name="title" label={t("tasks.titleField")}>
        <Input id="title" name="title" required maxLength={200} autoComplete="off" />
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
        <NativeSelect id="category" name="category" defaultValue="general">
          {EVENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`calendar.categories.${c}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="description" label={t("common.description")}>
        <Input id="description" name="description" maxLength={5000} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}
