import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { rangeBounds, type DateRange } from "@/lib/utils/dates";

type Client = SupabaseClient<Database>;

const num = (value: number | string | null | undefined) => Number(value ?? 0);

export async function getFinanceOverview(client: Client, range: DateRange) {
  const [summary, categories, daily] = await Promise.all([
    client.rpc("finance_summary", { p_from: range.from, p_to: range.to }),
    client.rpc("spending_by_category", { p_from: range.from, p_to: range.to }),
    client.rpc("daily_cash_flow", { p_from: range.from, p_to: range.to }),
  ]);
  if (summary.error) throw summary.error;
  if (categories.error) throw categories.error;
  if (daily.error) throw daily.error;

  const row = summary.data?.[0];
  return {
    totalBalance: num(row?.total_balance),
    spendableBalance: num(row?.spendable_balance),
    income: num(row?.income),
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
