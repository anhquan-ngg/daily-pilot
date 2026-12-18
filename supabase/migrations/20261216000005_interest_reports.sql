create view public.finance_report_entries with (security_invoker = true) as
select t.user_id,t.occurred_on,t.wallet_id,t.category_id,t.refund_of_id,
  case
    when p.id is not null then case when p.reversal_of_id is null then t.amount else -t.amount end
    when t.type = 'income' and t.refund_of_id is null then t.amount else 0
  end as income,
  case
    when p.id is not null then 0
    when t.type = 'expense' then t.amount when t.refund_of_id is not null then -t.amount else 0
  end as expense,
  case when p.id is not null then case when p.reversal_of_id is null then t.amount else -t.amount end
    else 0 end as interest_income,
  case when t.debt_charge_id is not null then t.amount else 0 end as interest_expense,
  t.debt_repayment_id
from public.transactions t left join public.interest_postings p on p.id = t.interest_posting_id and p.user_id = t.user_id;
revoke all on public.finance_report_entries from public, anon, authenticated;
grant select on public.finance_report_entries to authenticated;

create or replace function public.finance_summary(p_from date, p_to date)
returns table (total_balance bigint,income bigint,expense bigint,refunds bigint,net_cash_flow bigint,spendable_balance bigint)
language sql stable set search_path = '' as $$
  with totals as (
    select coalesce(sum(e.income),0)::bigint as income, coalesce(sum(e.expense),0)::bigint as expense,
      coalesce(sum(-e.expense) filter (where e.refund_of_id is not null),0)::bigint as refunds
    from public.finance_report_entries e where e.occurred_on between p_from and p_to
  ), balances as (
    select coalesce(sum(b.balance),0)::bigint as total,
      coalesce(sum(b.balance) filter (where w.type not in ('savings','credit_card','pay_later')),0)::bigint as spendable
    from public.wallet_balances b join public.wallets w on w.id = b.wallet_id and w.user_id = b.user_id
    where w.archived_at is null
  )
  select b.total,t.income,t.expense,t.refunds,t.income-t.expense,b.spendable from balances b cross join totals t;
$$;

create or replace function public.daily_cash_flow(p_from date,p_to date)
returns table(day date,income bigint,expense bigint) language sql stable set search_path = '' as $$
  select p_from + d,coalesce(sum(e.income),0)::bigint,coalesce(sum(e.expense),0)::bigint
  from pg_catalog.generate_series(0,case when p_to-p_from <= 731 then p_to-p_from else -1 end) d
  left join public.finance_report_entries e on e.occurred_on = p_from + d
  group by d order by d;
$$;

create or replace function public.spending_by_category(p_from date,p_to date)
returns table(category_id uuid,category_name text,system_key text,color text,amount bigint)
language sql stable set search_path = '' as $$
  with totals as (
    select case when e.refund_of_id is not null then o.category_id else e.category_id end as id,
      sum(e.expense)::bigint as amount
    from public.finance_report_entries e left join public.transactions o on o.id = e.refund_of_id and o.user_id = e.user_id
    where e.occurred_on between p_from and p_to and e.expense <> 0 group by 1
  )
  select c.id,c.name,c.system_key,c.color,t.amount from totals t left join public.categories c on c.id = t.id
  where t.amount > 0 order by t.amount desc;
$$;

create function public.finance_details(p_from date,p_to date)
returns table(assets bigint,liabilities bigint,interest_income bigint,interest_expense bigint,debt_payments bigint)
language sql stable set search_path = '' as $$
  with balances as (
    -- Amounts of different currencies are never added together; interest and debt exist only in VND.
    select coalesce(sum(greatest(0,b.balance)),0)::bigint as assets,
      coalesce(sum(greatest(0,-b.balance)),0)::bigint as liabilities
    from public.wallet_balances b join public.wallets w on w.id = b.wallet_id and w.user_id = b.user_id
    where w.archived_at is null and w.currency = 'VND'
  ), interest as (
    select coalesce(sum(e.interest_income),0)::bigint as earned,coalesce(sum(e.interest_expense),0)::bigint as charged
    from public.finance_report_entries e where e.occurred_on between p_from and p_to
  ), payments as (
    select coalesce(sum(case when r.reversal_of_id is null then r.amount else -r.amount end),0)::bigint as paid
    from public.debt_repayments r where r.occurred_on between p_from and p_to
  )
  select b.assets,b.liabilities,i.earned,i.charged,p.paid from balances b cross join interest i cross join payments p;
$$;
revoke all on function public.finance_details(date,date) from public,anon,authenticated,service_role;
grant execute on function public.finance_details(date,date) to authenticated;
