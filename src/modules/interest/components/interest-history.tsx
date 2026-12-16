"use client";

import { useTranslations } from "next-intl";
import { z } from "zod";
import { Money } from "@/components/shared/money";
import { Badge } from "@/components/ui/badge";
import type { InterestPostingRow } from "@/types/database";
import { BALANCE_METHODS, RATE_PERIODS } from "../schemas/interest";
import { buildPostingHistory } from "../utils/interest";

const calculationSchema = z.array(
  z.object({
    method: z.enum(BALANCE_METHODS),
    rate: z.number(),
    ratePeriod: z.enum(RATE_PERIODS),
    enabled: z.boolean(),
  }),
);

export function InterestHistory({ postings }: { postings: readonly InterestPostingRow[] }) {
  const t = useTranslations("interest");
  const entries = buildPostingHistory(postings);
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{t("historyEmpty")}</p>;
  return (
    <ul className="divide-y text-sm">
      {entries.map(({ posting, kind, reversed }) => {
        const calculation = calculationSchema.safeParse(posting.calculation);
        const samples = calculation.success ? calculation.data : [];
        const summary = Array.from(
          new Set(
            samples
              .filter((day) => day.enabled)
              .map((day) => t("ratePerPeriod", { rate: day.rate, period: t(`periods.${day.ratePeriod}`) })),
          ),
        ).join(" · ");
        return (
          <li key={posting.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className={reversed ? "truncate text-muted-foreground line-through" : "truncate"}>
                {t("periodLabel", { from: posting.period_start, to: posting.period_end })}
              </p>
              <p className="text-xs text-muted-foreground">{t("postedOn", { date: posting.posted_on })}</p>
              {samples[0] ? (
                <p className="text-xs text-muted-foreground">
                  {t(`methods.${samples[0].method}`)}
                  {summary ? ` · ${summary}` : ""}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {kind === "reversal" ? <Badge variant="outline">{t("reversal")}</Badge> : null}
              {reversed ? <Badge variant="secondary">{t("reversed")}</Badge> : null}
              <Money amount={kind === "reversal" ? -posting.amount : posting.amount} signed />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
