import { CalendarDays, ListChecks, Wallet } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { PageHeader } from "@/components/shared/page-header";
import { RangeFilter } from "@/components/shared/range-filter";
import { WeekStrip } from "@/components/shared/week-strip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
  const { client, preferences, profile } = await getAppContext(locale);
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

  const name = profile?.display_name?.trim();
  return (
    <>
      <div className="flex min-w-0 items-center justify-between gap-4">
        <PageHeader title={name ? t("greeting", { name }) : t("title")} className="min-w-0 border-0 pb-0 sm:pb-0" />
        {name || profile?.avatar_url ? (
          <Avatar aria-hidden size="lg" className="size-12 bg-card">
            {profile?.avatar_url ? <AvatarImage src={profile.avatar_url} alt="" referrerPolicy="no-referrer" /> : null}
            <AvatarFallback>{name?.slice(0, 1).toLocaleUpperCase(locale)}</AvatarFallback>
          </Avatar>
        ) : null}
      </div>
      <WeekStrip today={today} weekStartsOn={preferences.week_starts_on} />

      <section aria-label={t("netWorth")} className="space-y-4">
        <Card className="border-transparent bg-tint-amber text-tint-amber-foreground">
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">{t("netWorth")}</h2>
              <RangeFilter preset={preset} range={range} />
            </div>
            <Money
              amount={overview.totalBalance}
              currency={preferences.currency}
              className="block text-[clamp(1.875rem,7vw,3rem)] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]"
            />
            <dl className="grid grid-cols-1 gap-3 text-sm @min-[32rem]/main:grid-cols-3">
              {([
                ["spendableBalance", overview.spendableBalance],
                ["assets", overview.assets],
                ["liabilities", overview.liabilities],
              ] as const).map(([label, amount]) => (
                <div key={label} className="min-w-0 space-y-1">
                  <dt>{t(label)}</dt>
                  <dd className="font-semibold [overflow-wrap:anywhere]">
                    <Money amount={amount} currency={preferences.currency} />
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
        <ul className="-mx-1 grid auto-cols-[minmax(10rem,44%)] grid-flow-col gap-3 overflow-x-auto px-1 pb-1 @min-[32rem]/main:auto-cols-fr sm:gap-4">
          <li>
            <StatCard label={t("income")} className="h-full border-transparent bg-tint-sand text-tint-sand-foreground" value={<Money amount={overview.income} currency={preferences.currency} />} />
          </li>
          <li>
            <StatCard label={t("expense")} className="h-full border-transparent bg-tint-rose text-tint-rose-foreground" value={<Money amount={overview.expense} currency={preferences.currency} />} />
          </li>
          <li>
            <StatCard label={t("netCashFlow")} className="h-full border-transparent bg-tint-lavender text-tint-lavender-foreground" value={<Money amount={overview.netCashFlow} currency={preferences.currency} signed />} />
          </li>
        </ul>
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

      <section className="grid grid-cols-2 gap-3 @min-[48rem]/main:grid-cols-4 sm:gap-4">
        <StatCard
          label={t("overdueTasks")}
          tone={taskStats.overdue > 0 ? "danger" : "default"}
          value={taskStats.overdue}
        />
        <StatCard
          label={t("taskCompletion")}
          value={`${taskStats.completionRate}%`}
        />
        <StatCard
          label={t("focusTime")}
          value={<span className="font-mono">{formatDuration(timeBreakdown.totalSeconds)}</span>}
        />
        <StatCard
          label={t("todayEvents")}
          value={todayEvents.length}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 @min-[54rem]/main:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle>{t("todayTasks")}</CardTitle>
              <Link href={{ pathname: "/tasks", query: { view: "today" } }} className="shrink-0 text-sm font-medium text-brand-ink hover:underline">
                {t("viewAll")}
              </Link>
            </div>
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
            <div className="flex items-baseline justify-between gap-2">
              <CardTitle>{t("todayEvents")}</CardTitle>
              <Link href="/calendar" className="shrink-0 text-sm font-medium text-brand-ink hover:underline">
                {t("viewAll")}
              </Link>
            </div>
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

      <div className="grid grid-cols-1 gap-4 @min-[54rem]/main:grid-cols-2">
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium">{t("recentTransactions")}</h2>
            <Link href="/transactions" className="text-sm text-brand-ink hover:underline">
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
