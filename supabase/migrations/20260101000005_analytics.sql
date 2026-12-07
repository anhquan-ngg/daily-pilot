-- Analytics: server-side aggregation. SECURITY INVOKER so RLS scopes every
-- query to the caller; ranges are inclusive calendar dates in the user's
-- timezone (transactions.occurred_on is already a local date).
--
-- Metric definitions: docs/database/FINANCIAL_MODEL.md.
--   income    = sum(income) - refunds netted against expenses are excluded
--   expense   = sum(expense) - sum(refunds)
--   net       = income - expense
-- Transfers are never part of income, expense or net.

create or replace function public.finance_summary(p_from date, p_to date)
returns table (
  total_balance bigint,
  income bigint,
  expense bigint,
  refunds bigint,
  net_cash_flow bigint
)
language sql
stable
set search_path = ''
as $$
  with range_totals as (
    select
      coalesce(sum(t.amount) filter (where t.type = 'income' and t.refund_of_id is null), 0)::bigint as income,
      coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::bigint as gross_expense,
      coalesce(sum(t.amount) filter (where t.type = 'income' and t.refund_of_id is not null), 0)::bigint as refunds
    from public.transactions t
    where t.occurred_on between p_from and p_to
  ),
  balance as (
    select coalesce(sum(b.balance), 0)::bigint as total
    from public.wallet_balances b
    join public.wallets w on w.id = b.wallet_id
    where w.archived_at is null
  )
  select
    balance.total,
    range_totals.income,
    (range_totals.gross_expense - range_totals.refunds)::bigint,
    range_totals.refunds,
    (range_totals.income - (range_totals.gross_expense - range_totals.refunds))::bigint
  from range_totals, balance;
$$;

create or replace function public.spending_by_category(p_from date, p_to date)
returns table (
  category_id uuid,
  category_name text,
  system_key text,
  color text,
  amount bigint
)
language sql
stable
set search_path = ''
as $$
  with movements as (
    select t.category_id, t.amount as delta
    from public.transactions t
    where t.type = 'expense' and t.occurred_on between p_from and p_to
    union all
    -- A refund reduces the category of the expense it refunds.
    select o.category_id, -r.amount
    from public.transactions r
    join public.transactions o on o.id = r.refund_of_id and o.user_id = r.user_id
    where r.refund_of_id is not null and r.occurred_on between p_from and p_to
  ),
  totals as (
    select m.category_id, sum(m.delta)::bigint as amount
    from movements m
    group by m.category_id
  )
  select c.id, c.name, c.system_key, c.color, totals.amount
  from totals
  left join public.categories c on c.id = totals.category_id
  where totals.amount > 0
  order by totals.amount desc;
$$;

create or replace function public.daily_cash_flow(p_from date, p_to date)
returns table (day date, income bigint, expense bigint)
language sql
stable
set search_path = ''
as $$
  select
    d::date as day,
    coalesce(sum(t.amount) filter (where t.type = 'income' and t.refund_of_id is null), 0)::bigint as income,
    (
      coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)
      - coalesce(sum(t.amount) filter (where t.type = 'income' and t.refund_of_id is not null), 0)
    )::bigint as expense
  from generate_series(p_from, p_to, interval '1 day') as d
  left join public.transactions t on t.occurred_on = d::date
  where p_to - p_from <= 731
  group by d
  order by d;
$$;

-- Time per activity category. Running timers are measured up to p_now so
-- the result is deterministic for a given call.
create or replace function public.time_by_category(
  p_from timestamptz, p_to timestamptz, p_now timestamptz default now()
)
returns table (category text, seconds bigint)
language sql
stable
set search_path = ''
as $$
  select
    e.category,
    coalesce(sum(
      extract(epoch from (
        least(coalesce(e.ended_at, p_now), p_to) - greatest(e.started_at, p_from)
      ))
    ), 0)::bigint as seconds
  from public.time_entries e
  where e.started_at < p_to
    and coalesce(e.ended_at, p_now) > p_from
  group by e.category
  having coalesce(sum(
      extract(epoch from (
        least(coalesce(e.ended_at, p_now), p_to) - greatest(e.started_at, p_from)
      ))
    ), 0) > 0
  order by seconds desc;
$$;

create or replace function public.task_stats(p_today date)
returns table (todo bigint, in_progress bigint, overdue bigint, completed bigint, due_today bigint)
language sql
stable
set search_path = ''
as $$
  select
    count(*) filter (where status = 'todo'),
    count(*) filter (where status = 'in_progress'),
    count(*) filter (where status in ('todo', 'in_progress') and due_on < p_today),
    count(*) filter (where status = 'completed'),
    count(*) filter (where status in ('todo', 'in_progress') and due_on = p_today)
  from public.tasks;
$$;

revoke all on function
  public.finance_summary(date, date),
  public.spending_by_category(date, date),
  public.daily_cash_flow(date, date),
  public.time_by_category(timestamptz, timestamptz, timestamptz),
  public.task_stats(date)
from public, anon;
grant execute on function
  public.finance_summary(date, date),
  public.spending_by_category(date, date),
  public.daily_cash_flow(date, date),
  public.time_by_category(timestamptz, timestamptz, timestamptz),
  public.task_stats(date)
to authenticated;
