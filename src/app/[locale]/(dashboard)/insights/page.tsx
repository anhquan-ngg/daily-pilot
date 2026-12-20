import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { RangeFilter } from "@/components/shared/range-filter";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAppContext } from "@/lib/auth/context";
import { parseRange, todayIn } from "@/lib/utils/dates";
import { FinancePanels } from "@/modules/analytics/components/finance-panels";
import { TimePanel } from "@/modules/analytics/components/time-panel";
import { getFinanceOverview, getTaskStats, getTimeBreakdown } from "@/modules/analytics/services/analytics-service";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function InsightsPage({ params, searchParams }: PageProps<"/[locale]/insights">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("insights");
  const { client, preferences } = await getAppContext(locale);
  const { preset, range } = parseRange(
    { range: first(sp.range), from: first(sp.from), to: first(sp.to) },
    preferences.timezone,
    preferences.week_starts_on as 0 | 1 | 2 | 3 | 4 | 5 | 6,
  );
  const [overview, time, tasks] = await Promise.all([
    getFinanceOverview(client, range),
    getTimeBreakdown(client, range, preferences.timezone),
    getTaskStats(client, todayIn(preferences.timezone)),
  ]);

  return (
    <>
      <PageHeader title={t("title")} actions={<RangeFilter preset={preset} range={range} />} />
      <h2 className="text-lg font-semibold">{t("finance")}</h2>
      <FinancePanels overview={overview} currency={preferences.currency} />
      <h2 className="text-lg font-semibold">{t("productivity")}</h2>
      <section className="grid grid-cols-1 gap-4 @min-[32rem]/main:grid-cols-3">
        <StatCard label={t("tasksOpen")} value={tasks.todo + tasks.inProgress} />
        <StatCard label={t("tasksCompleted")} value={tasks.completed} />
        <StatCard label={t("completionRate")} value={`${tasks.completionRate}%`} />
      </section>
      <TimePanel breakdown={time} title={t("timeByActivity")} />
      <Card>
        <CardHeader>
          <CardTitle>{t("definitionsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>{t("definitionIncome")}</li>
            <li>{t("definitionExpense")}</li>
            <li>{t("definitionNet")}</li>
            <li>{t("definitionBalance")}</li>
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
