import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CalendarDays,
  Clock,
  ListChecks,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { PageHeader } from "@/components/shared/page-header";
import { RangeFilter } from "@/components/shared/range-filter";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { getAppContext } from "@/lib/auth/context";
import { formatDuration, parseRange, todayIn } from "@/lib/utils/dates";
import { FinancePanels } from "@/modules/analytics/components/finance-panels";
import { TimePanel } from "@/modules/analytics/components/time-panel";
import { getFinanceOverview, getTaskStats, getTimeBreakdown } from "@/modules/analytics/services/analytics-service";
import { EventRow } from "@/modules/calendar/components/event-chip";
import { listEvents } from "@/modules/calendar/services/calendar-service";
import { groupEventsByDay } from "@/modules/calendar/utils/grid";
import { listDebts } from "@/modules/debt/services/debt-service";
import { listTasks } from "@/modules/task/services/task-service";
import { TaskList } from "@/modules/task/components/task-list";
import { TransactionList } from "@/modules/transaction/components/transaction-list";
import { listTransactions } from "@/modules/transaction/services/transaction-service";

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function OverviewPage({ params, searchParams }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const t = await getTranslations("dashboard");
  const { client, preferences } = await getAppContext(locale);
  const tz = preferences.timezone;
  const today = todayIn(tz);
  const { preset, range } = parseRange(
    { range: first(sp.range), from: first(sp.from), to: first(sp.to) },
    tz,
    preferences.week_starts_on as 0 | 1 | 2 | 3 | 4 | 5 | 6,
  );

  const [overview, timeBreakdown, taskStats, todayTasks, events] = await Promise.all([
    getFinanceOverview(client, range),
    getTimeBreakdown(client, range, tz),
    getTaskStats(client, today),
    listTasks(client, { view: "today" }, today),
    listEvents(client, { from: today, to: today }, tz),
  ]);
  const [recent, debts] = await Promise.all([listTransactions(client, { page: 1 }), listDebts(client)]);
  const due = debts
    .filter((debt) => !debt.archived_at && (Number(debt.next_due_amount) > 0 || Number(debt.overdue_amount) > 0))
    .sort(
      (a, b) =>
        Number(b.overdue_amount) - Number(a.overdue_amount) ||
        (a.next_due_date ?? "9999").localeCompare(b.next_due_date ?? "9999"),
    )
    .slice(0, 3);
  const debtT = await getTranslations("debts");
  const todayEvents = groupEventsByDay(events, { from: today, to: today }, tz).get(today) ?? [];

  return (
    <>
      <PageHeader title={t("title")} actions={<RangeFilter preset={preset} range={range} />} />

      <section aria-label={t("title")} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("assets")} value={<Money amount={overview.assets} currency={preferences.currency} />} />
        <StatCard
          label={t("liabilities")}
          value={<Money amount={overview.liabilities} currency={preferences.currency} />}
        />
        <StatCard
          label={t("netWorth")}
          icon={<Wallet aria-hidden className="size-4" />}
          value={<Money amount={overview.totalBalance} currency={preferences.currency} />}
        />
        <StatCard
          label={t("spendableBalance")}
          icon={<Banknote aria-hidden className="size-4" />}
          value={<Money amount={overview.spendableBalance} currency={preferences.currency} />}
        />
        <StatCard
          label={t("income")}
          tone="success"
          icon={<ArrowDownLeft aria-hidden className="size-4" />}
          value={<Money amount={overview.income} currency={preferences.currency} />}
        />
        <StatCard
          label={t("expense")}
          tone="danger"
          icon={<ArrowUpRight aria-hidden className="size-4" />}
          value={<Money amount={overview.expense} currency={preferences.currency} />}
        />
        <StatCard
          label={t("netCashFlow")}
          tone={overview.netCashFlow < 0 ? "danger" : overview.netCashFlow > 0 ? "success" : "default"}
          icon={<TrendingUp aria-hidden className="size-4" />}
          value={<Money amount={overview.netCashFlow} currency={preferences.currency} signed />}
        />
      </section>

      <FinancePanels overview={overview} currency={preferences.currency} />
      {due.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{debtT("upcoming")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {due.map((debt) => (
                <li key={debt.wallet_id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <Link href={`/debts/${debt.wallet_id}`} className="text-primary hover:underline">
                    {debt.name}
                  </Link>
                  <span>
                    {Number(debt.overdue_amount) > 0
                      ? debtT("overdue")
                      : debtT("nextDue", { date: debt.next_due_date ?? today })}
                    {" · "}
                    <Money amount={Number(debt.overdue_amount) || Number(debt.next_due_amount)} />
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("overdueTasks")}
          tone={taskStats.overdue > 0 ? "danger" : "default"}
          icon={<ListChecks aria-hidden className="size-4" />}
          value={taskStats.overdue}
        />
        <StatCard
          label={t("taskCompletion")}
          icon={<ListChecks aria-hidden className="size-4" />}
          value={`${taskStats.completionRate}%`}
        />
        <StatCard
          label={t("focusTime")}
          icon={<Clock aria-hidden className="size-4" />}
          value={<span className="font-mono">{formatDuration(timeBreakdown.totalSeconds)}</span>}
        />
        <StatCard
          label={t("todayEvents")}
          icon={<CalendarDays aria-hidden className="size-4" />}
          value={todayEvents.length}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("todayTasks")}</CardTitle>
          </CardHeader>
          <CardContent>
            {todayTasks.length === 0 ? (
              <EmptyState icon={ListChecks} message={t("noTasksToday")} />
            ) : (
              <TaskList tasks={todayTasks.slice(0, 6)} today={today} />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("todayEvents")}</CardTitle>
          </CardHeader>
          <CardContent>
            {todayEvents.length === 0 ? (
              <EmptyState icon={CalendarDays} message={t("noEventsToday")} />
            ) : (
              <ul className="space-y-2">
                {todayEvents.map((e) => (
                  <EventRow key={e.id} event={e} timeZone={tz} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t("recentTransactions")}</h2>
            <Link href="/transactions" className="text-sm text-primary hover:underline">
              {t("viewAll")}
            </Link>
          </div>
          {recent.items.length === 0 ? (
            <EmptyState icon={Wallet} message={t("noTransactions")} />
          ) : (
            <TransactionList items={recent.items.slice(0, 6)} currency={preferences.currency} readOnly />
          )}
        </section>
        <TimePanel breakdown={timeBreakdown} title={t("timeAllocation")} />
      </div>
    </>
  );
}
