import { getTranslations } from "next-intl/server";
import { PillBarChart } from "@/components/charts/pill-bar-chart";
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
    <div className="grid grid-cols-1 gap-4 @min-[54rem]/main:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t("dashboard.cashFlow")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CashFlowChart data={overview.dailyCashFlow} />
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
            <PillBarChart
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
