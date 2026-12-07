"use client";

import { useTranslations } from "next-intl";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import { createManualEntryAction } from "../actions";
import { TIME_CATEGORIES } from "../schemas/time-entry";

export function ManualEntryForm({ onDone }: { onDone?: () => void }) {
  const t = useTranslations();
  return (
    <ActionForm action={createManualEntryAction} submitLabel={t("common.add")} onSuccess={onDone}>
      <Field name="category" label={t("time.activity")}>
        <NativeSelect id="category" name="category" defaultValue="work">
          {TIME_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`time.categories.${c}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="start" label={t("calendar.start")}>
          <Input id="start" name="start" type="datetime-local" required />
        </Field>
        <Field name="end" label={t("calendar.end")}>
          <Input id="end" name="end" type="datetime-local" required />
        </Field>
      </div>
      <Field name="description" label={t("common.description")}>
        <Input id="description" name="description" maxLength={500} autoComplete="off" />
      </Field>
    </ActionForm>
  );
}
