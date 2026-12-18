"use client";

import { History, Percent } from "lucide-react";
import { useTranslations } from "next-intl";
import { FormDialog } from "@/components/shared/form-dialog";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import type { InterestPostingRow, InterestTermsRow, WalletRow } from "@/types/database";
import { currentTerms, formatRate } from "../utils/interest";
import { InterestHistory } from "./interest-history";
import { InterestTermsForm } from "./interest-terms-form";

export function InterestSection({
  wallet,
  terms,
  postings,
  preview,
  today,
}: {
  wallet: WalletRow;
  terms: readonly InterestTermsRow[];
  postings: readonly InterestPostingRow[];
  /** `null`: not available until the period ends; `undefined`: could not be loaded. */
  preview: number | null | undefined;
  today: string;
}) {
  const t = useTranslations("interest");
  const active = currentTerms(terms, today);
  const archived = wallet.archived_at !== null;
  if (!active && archived) return null;

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Percent className="size-3.5" aria-hidden />
        {t("title")}
      </div>
      {active ? (
        <div className="space-y-1 text-sm">
          <p>
            {active.enabled
              ? t("ratePerPeriod", { rate: formatRate(active.rate), period: t(`periods.${active.rate_period}`) })
              : t("off")}
          </p>
          {active.enabled ? (
            <p className="text-xs text-muted-foreground">
              {t(`methods.${active.balance_method}`)} · {t(`frequencies.${active.posting_frequency}`)}
            </p>
          ) : null}
          {active.enabled && preview !== undefined ? (
            <p className="text-xs text-muted-foreground">
              {t("preview")}:{" "}
              {preview === null ? t("previewPending") : preview === 0 ? t("previewNone") : <Money amount={preview} />}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("notConfigured")}</p>
      )}
      <div className="flex flex-wrap items-center gap-1">
        {archived ? null : (
          <FormDialog
            trigger={
              <Button variant="ghost" size="sm">
                {active ? t("settings") : t("setup")}
              </Button>
            }
            title={t("settings")}
          >
            <InterestTermsForm walletId={wallet.id} terms={active} today={today} />
          </FormDialog>
        )}
        {active ? (
          <FormDialog
            trigger={
              <Button variant="ghost" size="sm">
                <History className="size-3.5" />
                {t("history")}
              </Button>
            }
            title={t("history")}
          >
            <InterestHistory postings={postings} />
          </FormDialog>
        ) : null}
      </div>
    </div>
  );
}
