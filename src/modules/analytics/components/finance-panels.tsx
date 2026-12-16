import { getTranslations } from "next-intl/server";
import { BreakdownList } from "@/components/charts/breakdown-list";
import { CashFlowChart } from "@/components/charts/cash-flow-chart";
import { Money } from "@/components/shared/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { getFinanceOverview } from "../services/analytics-service";

type Overview = Awaited<ReturnType<typeof getFinanceOverview>>;

export async function FinancePanels({ overview, currency }: { overview: Overview; currency: string }) {
  const t = await getTranslations();
  const categoryLabel = (c: Overview["spendingByCategory"][number]) =>
    c.systemKey && t.has(`transactions.categories.${c.systemKey}`)
      ? t(`transactions.categories.${c.systemKey}`)
      : (c.name ?? t("transactions.uncategorized"));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {!overview.financeFresh ? (
        <p role="status" className="text-sm text-muted-foreground lg:col-span-2">
          {t("interest.refreshFailed")}
        </p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.cashFlow")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CashFlowChart data={overview.dailyCashFlow} />
          <dl className="mt-4 grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 border-t pt-3 text-sm">
            <dt>{t("transactions.categories.interest_income")}</dt>
            <dd>
              <Money amount={overview.interestIncome} currency="VND" />
            </dd>
            <dt>{t("transactions.categories.interest_expense")}</dt>
            <dd>
              <Money amount={overview.interestExpense} currency="VND" />
            </dd>
            <dt>{t("transactions.debtPayment")}</dt>
            <dd>
              <Money amount={overview.debtPayments} currency="VND" />
            </dd>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.spendingByCategory")}</CardTitle>
        </CardHeader>
        <CardContent>
          {overview.spendingByCategory.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("dashboard.noSpending")}</p>
          ) : (
            <BreakdownList
              items={overview.spendingByCategory.map((c) => ({
                key: c.categoryId ?? "none",
                label: categoryLabel(c),
                value: c.amount,
                color: c.color,
                display: <Money amount={c.amount} currency={currency} />,
              }))}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
