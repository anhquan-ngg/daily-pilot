"use client";

import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import type { PreferencesRow } from "@/types/database";
import { savePreferencesAction } from "../actions";

export function PreferencesForm({
  preferences,
  displayName,
  email,
  timezones,
}: {
  preferences: Pick<
    PreferencesRow,
    | "locale"
    | "theme"
    | "timezone"
    | "currency"
    | "week_starts_on"
    | "focus_minutes"
    | "short_break_minutes"
    | "long_break_minutes"
  >;
  displayName: string;
  email: string;
  timezones: string[];
}) {
  const t = useTranslations();
  const { setTheme } = useTheme();
  return (
    <ActionForm action={savePreferencesAction} submitLabel={t("common.save")}>
      <Field name="email" label={t("settings.email")}>
        <Input id="email" value={email} readOnly disabled />
      </Field>
      <Field name="displayName" label={t("settings.displayName")}>
        <Input id="displayName" name="displayName" defaultValue={displayName} maxLength={120} autoComplete="name" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="locale" label={t("settings.language")}>
          <NativeSelect id="locale" name="locale" defaultValue={preferences.locale}>
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </NativeSelect>
        </Field>
        <Field name="theme" label={t("settings.theme")}>
          <NativeSelect
            id="theme"
            name="theme"
            defaultValue={preferences.theme}
            onChange={(e) => setTheme(e.target.value)}
          >
            {(["light", "dark", "system"] as const).map((v) => (
              <option key={v} value={v}>
                {t(`theme.${v}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field name="timezone" label={t("settings.timezone")}>
          <NativeSelect id="timezone" name="timezone" defaultValue={preferences.timezone}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field name="currency" label={t("settings.currency")}>
          <NativeSelect id="currency" name="currency" defaultValue={preferences.currency}>
            <option value="VND">VND</option>
          </NativeSelect>
        </Field>
        <Field name="weekStartsOn" label={t("settings.weekStartsOn")}>
          <NativeSelect id="weekStartsOn" name="weekStartsOn" defaultValue={String(preferences.week_starts_on)}>
            {[1, 0, 6].map((d) => (
              <option key={d} value={d}>
                {t(`settings.days.${d}`)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <div className="space-y-3 border-t pt-4">
        <p className="text-sm font-medium">{t("settings.pomodoroTitle")}</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field name="focusMinutes" label={t("settings.focusMinutes")}>
            <Input
              id="focusMinutes"
              name="focusMinutes"
              type="number"
              min={1}
              max={180}
              required
              defaultValue={preferences.focus_minutes}
            />
          </Field>
          <Field name="shortBreakMinutes" label={t("settings.shortBreakMinutes")}>
            <Input
              id="shortBreakMinutes"
              name="shortBreakMinutes"
              type="number"
              min={1}
              max={60}
              required
              defaultValue={preferences.short_break_minutes}
            />
          </Field>
          <Field name="longBreakMinutes" label={t("settings.longBreakMinutes")}>
            <Input
              id="longBreakMinutes"
              name="longBreakMinutes"
              type="number"
              min={1}
              max={120}
              required
              defaultValue={preferences.long_break_minutes}
            />
          </Field>
        </div>
      </div>
    </ActionForm>
  );
}
