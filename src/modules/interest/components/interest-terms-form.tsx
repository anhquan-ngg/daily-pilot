"use client";

import { useTranslations } from "next-intl";
import { ActionForm } from "@/components/shared/action-form";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Input } from "@/components/ui/input";
import type { InterestTermsRow } from "@/types/database";
import { setInterestTermsAction } from "../actions";
import { BALANCE_METHODS, POSTING_FREQUENCIES, RATE_PERIODS } from "../schemas/interest";
import { formatRate } from "../utils/interest";

export function InterestTermsForm({
  walletId,
  terms,
  today,
}: {
  walletId: string;
  terms: InterestTermsRow | null;
  today: string;
}) {
  const t = useTranslations("interest");
  return (
    <ActionForm action={setInterestTermsAction} submitLabel={t("settings")} successMessage={t("saved")}>
      <input type="hidden" name="walletId" value={walletId} />
      <Field name="effectiveFrom" label={t("effectiveFrom")} hint={t("effectiveFromHint")}>
        <Input id="effectiveFrom" name="effectiveFrom" type="date" required defaultValue={today} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="enabled"
          value="true"
          defaultChecked={terms?.enabled ?? true}
          className="size-4 accent-primary"
        />
        {t("enabled")}
      </label>
      <Field name="rate" label={t("rate")} hint={t("rateHint")}>
        <Input
          id="rate"
          name="rate"
          inputMode="decimal"
          required
          autoComplete="off"
          defaultValue={terms ? formatRate(terms.rate) : ""}
        />
      </Field>
      <Field name="ratePeriod" label={t("ratePeriod")}>
        <NativeSelect id="ratePeriod" name="ratePeriod" defaultValue={terms?.rate_period ?? "annual"}>
          {RATE_PERIODS.map((value) => (
            <option key={value} value={value}>
              {t(`periods.${value}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="balanceMethod" label={t("balanceMethod")}>
        <NativeSelect id="balanceMethod" name="balanceMethod" defaultValue={terms?.balance_method ?? "daily_balance"}>
          {BALANCE_METHODS.map((value) => (
            <option key={value} value={value}>
              {t(`methods.${value}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field name="postingFrequency" label={t("postingFrequency")}>
        <NativeSelect
          id="postingFrequency"
          name="postingFrequency"
          defaultValue={terms?.posting_frequency ?? "monthly"}
        >
          {POSTING_FREQUENCIES.map((value) => (
            <option key={value} value={value}>
              {t(`frequencies.${value}`)}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </ActionForm>
  );
}
