-- finance_summary gains spendable_balance: balance of non-archived wallets
-- excluding savings wallets. Output columns change, so the function is
-- dropped and recreated (create or replace cannot alter a return type).

drop function public.finance_summary(date, date);

create function public.finance_summary(p_from date, p_to date)
returns table (
  total_balance bigint,
  income bigint,
  expense bigint,
  refunds bigint,
  net_cash_flow bigint,
  spendable_balance bigint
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
    select
      coalesce(sum(b.balance), 0)::bigint as total,
      coalesce(sum(b.balance) filter (where w.type <> 'savings'), 0)::bigint as spendable
    from public.wallet_balances b
    join public.wallets w on w.id = b.wallet_id
    where w.archived_at is null
  )
  select
    balance.total,
    range_totals.income,
    (range_totals.gross_expense - range_totals.refunds)::bigint,
    range_totals.refunds,
    (range_totals.income - (range_totals.gross_expense - range_totals.refunds))::bigint,
    balance.spendable
  from range_totals, balance;
$$;

revoke all on function public.finance_summary(date, date) from public, anon;
grant execute on function public.finance_summary(date, date) to authenticated;
