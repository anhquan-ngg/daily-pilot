import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { rangeBounds, type DateRange } from "@/lib/utils/dates";
import { catchUpDebts } from "@/modules/debt/services/debt-service";
import { catchUpInterest } from "@/modules/interest/services/interest-service";

type Client = SupabaseClient<Database>;

const num = (value: number | string | null | undefined) => Number(value ?? 0);

export async function getFinanceOverview(client: Client, range: DateRange) {
  const interestFresh = await catchUpInterest(client);
  const debtFresh = await catchUpDebts(client);
  const args = { p_from: range.from, p_to: range.to };
  const [summary, categories, daily, details] = await Promise.all([
    client.rpc("finance_summary", args),
    client.rpc("spending_by_category", args),
    client.rpc("daily_cash_flow", args),
    client.rpc("finance_details", args),
  ]);
  if (details.error) throw details.error;
  if (summary.error) throw summary.error;
  if (categories.error) throw categories.error;
  if (daily.error) throw daily.error;

  const row = summary.data?.[0];
  return {
    financeFresh: interestFresh && debtFresh,
    totalBalance: num(row?.total_balance),
    spendableBalance: num(row?.spendable_balance),
    income: num(row?.income),
    assets: num(details.data?.[0]?.assets),
    liabilities: num(details.data?.[0]?.liabilities),
    interestIncome: num(details.data?.[0]?.interest_income),
    interestExpense: num(details.data?.[0]?.interest_expense),
    debtPayments: num(details.data?.[0]?.debt_payments),
    expense: num(row?.expense),
    netCashFlow: num(row?.net_cash_flow),
    spendingByCategory: (categories.data ?? []).map((c) => ({
      categoryId: c.category_id,
      name: c.category_name,
      systemKey: c.system_key,
      color: c.color,
      amount: num(c.amount),
    })),
    dailyCashFlow: (daily.data ?? []).map((d) => ({
      day: d.day,
      income: num(d.income),
      expense: num(d.expense),
    })),
  };
}

export async function getTimeBreakdown(client: Client, range: DateRange, timeZone: string) {
  const { start, end } = rangeBounds(range, timeZone);
  const { data, error } = await client.rpc("time_by_category", {
    p_from: start.toISOString(),
    p_to: end.toISOString(),
    p_now: new Date().toISOString(),
  });
  if (error) throw error;
  const items = (data ?? []).map((row) => ({ category: row.category, seconds: num(row.seconds) }));
  return { items, totalSeconds: items.reduce((sum, item) => sum + item.seconds, 0) };
}

export async function getTaskStats(client: Client, today: string) {
  const { data, error } = await client.rpc("task_stats", { p_today: today });
  if (error) throw error;
  const row = data?.[0];
  const completed = num(row?.completed);
  const open = num(row?.todo) + num(row?.in_progress);
  return {
    todo: num(row?.todo),
    inProgress: num(row?.in_progress),
    overdue: num(row?.overdue),
    dueToday: num(row?.due_today),
    completed,
    completionRate: completed + open === 0 ? 0 : Math.round((completed / (completed + open)) * 100),
  };
}
