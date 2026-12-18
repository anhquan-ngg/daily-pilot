-- Managed debt: credit-card / pay-later wallets with effective-dated interest terms,
-- append-only statements, interest charges and repayments.
--
-- Design limits (v1):
--   * Only purchases (expense) and refunds (income with refund_of_id) are allowed on a managed debt
--     wallet, always dated today in the owner's timezone. Cash advances and ordinary transfers are rejected.
--   * Ledger rows on a managed debt wallet are immutable: no edit, no delete. Corrections are new rows
--     (refund, repayment reversal). Posted history is never recalculated or overwritten.
--   * Repayments are dated today; funding wallets are VND, not savings, not a liability.
--   * Interest accrues per day on the closing balance (Actual/365 Fixed), is charged at posting with the
--     shared rounding of finance_private.round_interest (half-up, carried remainder), either daily
--     (period = one day, posted next day) or per statement cycle (posted the day after the statement date,
--     or after the due date when the optional grace period is on; grace requires monthly posting).
--   * Statement/due days are 1-31 and clamped to the month length. The due date is the first clamped due day
--     after the statement date, capped at the next statement date so payment windows never overlap.
--   * Legacy credit_card wallets without a debt_accounts row keep their old behaviour.

alter table public.transactions add column debt_repayment_id uuid;
alter table public.transactions add column debt_charge_id uuid unique;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.debt_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null unique,
  creditor text check (creditor is null or char_length(btrim(creditor)) between 1 and 120),
  credit_limit bigint check (credit_limit is null or credit_limit between 1 and 9007199254740991),
  opened_on date not null check (isfinite(opened_on)),
  statement_day smallint not null check (statement_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  grace_if_paid_in_full boolean not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (wallet_id, user_id),
  foreign key (wallet_id, user_id) references public.wallets(id, user_id) on delete restrict
);
create index debt_accounts_user_idx on public.debt_accounts(user_id);
create trigger debt_accounts_set_updated_at before update on public.debt_accounts
for each row execute function public.set_updated_at();

create table public.debt_terms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null,
  effective_from date not null check (isfinite(effective_from)),
  rate numeric not null check (rate between 0 and 100 and scale(rate) <= 6),
  rate_period text not null check (rate_period in ('monthly','annual')),
  compounding text not null check (compounding in ('simple','compound')),
  posting_frequency text not null check (posting_frequency in ('daily','monthly')),
  created_at timestamptz not null default now(),
  unique (id, user_id), unique (wallet_id, effective_from),
  foreign key (wallet_id, user_id) references public.debt_accounts(wallet_id, user_id) on delete restrict
);
create index debt_terms_wallet_idx on public.debt_terms(user_id, wallet_id, effective_from desc);

create table public.debt_statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null,
  cycle_start date not null,
  statement_date date not null,
  due_date date not null,
  statement_balance bigint not null check (statement_balance >= 0),
  outstanding_interest bigint not null check (outstanding_interest >= 0),
  created_at timestamptz not null default now(),
  check (cycle_start <= statement_date and statement_date < due_date),
  unique (id, user_id), unique (wallet_id, statement_date),
  foreign key (wallet_id, user_id) references public.debt_accounts(wallet_id, user_id) on delete restrict
);
create index debt_statements_wallet_idx on public.debt_statements(user_id, wallet_id, statement_date desc);

create table public.debt_interest_charges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null,
  statement_id uuid,
  period_start date not null,
  period_end date not null,
  posted_on date not null,
  status text not null check (status in ('charged','zero','waived')),
  amount bigint not null check (amount between 0 and 9007199254740991),
  numerator numeric not null,
  carry_in numeric not null,
  carry_out numeric not null,
  calculation jsonb not null,
  created_at timestamptz not null default now(),
  check (period_start <= period_end and period_end < posted_on),
  check ((status = 'charged') = (amount > 0)),
  unique (id, user_id), unique (wallet_id, period_start),
  foreign key (wallet_id, user_id) references public.debt_accounts(wallet_id, user_id) on delete restrict,
  foreign key (statement_id, user_id) references public.debt_statements(id, user_id) on delete restrict
);
create index debt_interest_charges_wallet_idx on public.debt_interest_charges(user_id, wallet_id, period_end desc);

create table public.debt_repayments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('repayment','reversal')),
  source_wallet_id uuid not null,
  debt_wallet_id uuid not null,
  amount bigint not null check (amount between 1 and 9007199254740991),
  principal_amount bigint not null check (principal_amount >= 0),
  interest_amount bigint not null check (interest_amount >= 0),
  occurred_on date not null,
  note text check (note is null or char_length(note) <= 1000),
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) between 8 and 128),
  reversal_of_id uuid unique,
  created_at timestamptz not null default now(),
  check (amount = principal_amount + interest_amount),
  check (source_wallet_id <> debt_wallet_id),
  check ((kind = 'reversal') = (reversal_of_id is not null)),
  unique (id, user_id),
  foreign key (source_wallet_id, user_id) references public.wallets(id, user_id) on delete restrict,
  foreign key (debt_wallet_id, user_id) references public.debt_accounts(wallet_id, user_id) on delete restrict,
  foreign key (reversal_of_id, user_id) references public.debt_repayments(id, user_id) on delete restrict
);
create unique index debt_repayments_idempotency_uq on public.debt_repayments(user_id, idempotency_key)
  where idempotency_key is not null;
create index debt_repayments_debt_idx on public.debt_repayments(debt_wallet_id, occurred_on desc);
create index debt_repayments_source_idx on public.debt_repayments(source_wallet_id);
create index debt_repayments_user_idx on public.debt_repayments(user_id, occurred_on desc);

alter table public.transactions add foreign key (debt_repayment_id, user_id)
  references public.debt_repayments(id, user_id) on delete cascade;
alter table public.transactions add foreign key (debt_charge_id, user_id)
  references public.debt_interest_charges(id, user_id) on delete cascade;
create unique index transactions_debt_leg_uq on public.transactions(debt_repayment_id, type)
  where debt_repayment_id is not null;

alter table public.transactions drop constraint transactions_transfer_shape;
alter table public.transactions add constraint transactions_transfer_shape check (
  num_nonnulls(transfer_id, debt_repayment_id) = case when type in ('transfer_in','transfer_out') then 1 else 0 end
);
alter table public.transactions add constraint transactions_debt_links check (
  (debt_repayment_id is null or type in ('transfer_in','transfer_out'))
  and (debt_charge_id is null or (type = 'expense' and refund_of_id is null and interest_posting_id is null))
);

alter table public.debt_accounts enable row level security;
alter table public.debt_terms enable row level security;
alter table public.debt_statements enable row level security;
alter table public.debt_interest_charges enable row level security;
alter table public.debt_repayments enable row level security;
revoke all on public.debt_accounts, public.debt_terms, public.debt_statements,
  public.debt_interest_charges, public.debt_repayments from public, anon, authenticated;
grant select on public.debt_accounts, public.debt_terms, public.debt_statements,
  public.debt_interest_charges, public.debt_repayments to authenticated;
create policy debt_accounts_read on public.debt_accounts for select to authenticated using (user_id = (select auth.uid()));
create policy debt_terms_read on public.debt_terms for select to authenticated using (user_id = (select auth.uid()));
create policy debt_statements_read on public.debt_statements for select to authenticated using (user_id = (select auth.uid()));
create policy debt_interest_charges_read on public.debt_interest_charges for select to authenticated using (user_id = (select auth.uid()));
create policy debt_repayments_read on public.debt_repayments for select to authenticated using (user_id = (select auth.uid()));

-- Interest-expense category for debt charges (existing and new profiles). An existing user category with the
-- same name is left untouched; the system category then takes a different name.
create function finance_private.ensure_interest_expense_category(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := 'Interest expense';
begin
  if exists (select 1 from public.categories c where c.user_id = p_user and c.system_key = 'interest_expense') then
    return;
  end if;
  if exists (select 1 from public.categories c where c.user_id = p_user and c.kind = 'expense'
      and c.archived_at is null and lower(btrim(c.name)) = lower(v_name)) then
    v_name := 'Interest expense (system)';
  end if;
  if exists (select 1 from public.categories c where c.user_id = p_user and c.kind = 'expense'
      and c.archived_at is null and lower(btrim(c.name)) = lower(v_name)) then
    v_name := 'Interest expense (' || pg_catalog.substr(p_user::text, 1, 8) || ')';
  end if;
  insert into public.categories(user_id, kind, name, system_key) values (p_user, 'expense', v_name, 'interest_expense');
end;
$$;

select finance_private.ensure_interest_expense_category(p.id) from public.profiles p;

create function finance_private.seed_interest_expense_category() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.ensure_interest_expense_category(new.id);
  return new;
end;
$$;
create trigger profile_seed_interest_expense after insert on public.profiles
for each row execute function finance_private.seed_interest_expense_category();

-- ---------------------------------------------------------------------------
-- Append-only guards
-- ---------------------------------------------------------------------------
create function finance_private.deny_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if pg_catalog.pg_trigger_depth() = 1 then
    raise exception 'Debt history is append-only' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger debt_terms_append_only before update or delete on public.debt_terms
for each row execute function finance_private.deny_change();
create trigger debt_statements_append_only before update or delete on public.debt_statements
for each row execute function finance_private.deny_change();
create trigger debt_interest_charges_append_only before update or delete on public.debt_interest_charges
for each row execute function finance_private.deny_change();
create trigger debt_repayments_append_only before update or delete on public.debt_repayments
for each row execute function finance_private.deny_change();

-- Ledger rows on a managed debt wallet: purchases and refunds dated today, system rows by the engine only,
-- nothing ever edited or deleted, no ordinary transfers, no cash advances, no income.
create function finance_private.guard_debt_ledger() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_old boolean := false;
  v_new boolean := false;
  v_original public.transactions;
  v_liability numeric;
begin
  if tg_op <> 'INSERT' then
    v_old := old.debt_repayment_id is not null or old.debt_charge_id is not null
      or exists (select 1 from public.debt_accounts a where a.wallet_id = old.wallet_id and a.user_id = old.user_id);
  end if;
  if tg_op <> 'DELETE' then
    v_new := exists (select 1 from public.debt_accounts a where a.wallet_id = new.wallet_id and a.user_id = new.user_id);
    if new.refund_of_id is not null then
      select * into v_original from public.transactions t where t.id = new.refund_of_id and t.user_id = new.user_id;
      if v_original.debt_charge_id is not null then
        raise exception 'System transactions cannot be refunded' using errcode = '23514';
      end if;
      if new.wallet_id is distinct from v_original.wallet_id and (v_new or exists (
        select 1 from public.debt_accounts a where a.wallet_id = v_original.wallet_id and a.user_id = new.user_id
      )) then
        raise exception 'Debt refunds must use the original wallet' using errcode = '23514';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then
    if v_old and pg_catalog.pg_trigger_depth() = 1 then
      raise exception 'Debt wallet transactions cannot be changed' using errcode = '23514';
    end if;
    return old;
  end if;
  if v_old then
    raise exception 'Debt wallet transactions cannot be changed' using errcode = '23514';
  end if;
  if v_new and new.debt_charge_id is null then
    if new.debt_repayment_id is null then
      if not (new.type = 'expense' or (new.type = 'income' and new.refund_of_id is not null)) then
        raise exception 'Debt wallets accept only purchases, refunds and repayments' using errcode = '23514';
      end if;
      if new.occurred_on <> finance_private.today(new.user_id) then
        raise exception 'Debt wallet transactions must be dated today' using errcode = '23514';
      end if;
      if new.type = 'expense' then
        select -(w.opening_balance + coalesce((select sum(t.signed_amount) from public.transactions t
          where t.user_id = new.user_id and t.wallet_id = new.wallet_id), 0))::numeric + new.amount into v_liability
        from public.wallets w where w.user_id = new.user_id and w.id = new.wallet_id;
        if v_liability > 9007199254740991 then
          raise exception 'Debt balance limit exceeded' using errcode = '23514';
        end if;
      end if;
    end if;
    if new.occurred_on <= finance_private.debt_closed_through(new.user_id, new.wallet_id) then
      raise exception 'Interest period closed' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger transactions_guard_debt before insert or update or delete on public.transactions
for each row execute function finance_private.guard_debt_ledger();

-- ---------------------------------------------------------------------------
-- Calendar and position helpers
-- ---------------------------------------------------------------------------
-- First date >= p_from whose day-of-month is p_day, clamped to the month length.
create function finance_private.debt_month_date(p_from date, p_day integer) returns date
language sql immutable set search_path = '' as $$
  with m as (select date_trunc('month', p_from::timestamp)::date as d0),
  n as (select (m.d0 + interval '1 month')::date as d1, m.d0 from m)
  select case when n.d0 + least(p_day, n.d1 - n.d0) - 1 >= p_from
    then n.d0 + least(p_day, n.d1 - n.d0) - 1
    else n.d1 + least(p_day, ((n.d1 + interval '1 month')::date - n.d1)) - 1 end
  from n;
$$;

create function finance_private.debt_position(p_user uuid, p_wallet uuid, p_day date)
returns table (liability bigint, charged_interest bigint, principal bigint)
language sql stable set search_path = '' as $$
  with b as (
    select -(w.opening_balance + coalesce((select sum(t.signed_amount) from public.transactions t
      where t.user_id = p_user and t.wallet_id = p_wallet and t.occurred_on <= p_day), 0))::numeric as l
    from public.wallets w where w.user_id = p_user and w.id = p_wallet
  ), i as (
    select coalesce((select sum(c.amount) from public.debt_interest_charges c
        where c.user_id = p_user and c.wallet_id = p_wallet and c.posted_on <= p_day), 0)
      - coalesce((select sum(case r.kind when 'repayment' then r.interest_amount else -r.interest_amount end)
        from public.debt_repayments r
        where r.user_id = p_user and r.debt_wallet_id = p_wallet and r.occurred_on <= p_day), 0) as v
  )
  select b.l::bigint, i.v::bigint, (b.l - i.v)::bigint from b cross join i;
$$;

-- Daily accrual: base(d) x rate, expressed in numerator units (divide by 36500 for dong).
--   simple   base = principal = liability - charged unpaid interest
--   compound base = liability (principal plus explicitly charged interest)
create function finance_private.debt_interest(p_user uuid, p_wallet uuid, p_from date, p_to date)
returns table (numerator numeric, calculation jsonb)
language sql stable set search_path = '' as $$
  with opening as (
    select w.opening_balance + coalesce((select sum(t.signed_amount) from public.transactions t
        where t.user_id = p_user and t.wallet_id = p_wallet and t.occurred_on < p_from), 0) as balance,
      coalesce((select sum(c.amount) from public.debt_interest_charges c
        where c.user_id = p_user and c.wallet_id = p_wallet and c.posted_on < p_from), 0)
      - coalesce((select sum(case r.kind when 'repayment' then r.interest_amount else -r.interest_amount end)
        from public.debt_repayments r
        where r.user_id = p_user and r.debt_wallet_id = p_wallet and r.occurred_on < p_from), 0) as interest
    from public.wallets w where w.user_id = p_user and w.id = p_wallet
  ), mv as (
    select t.occurred_on as day, sum(t.signed_amount) as amount from public.transactions t
    where t.user_id = p_user and t.wallet_id = p_wallet and t.occurred_on between p_from and p_to
    group by t.occurred_on
  ), ch as (
    select c.posted_on as day, sum(c.amount) as amount from public.debt_interest_charges c
    where c.user_id = p_user and c.wallet_id = p_wallet and c.posted_on between p_from and p_to
    group by c.posted_on
  ), rp as (
    select r.occurred_on as day,
      sum(case r.kind when 'repayment' then r.interest_amount else -r.interest_amount end) as amount
    from public.debt_repayments r
    where r.user_id = p_user and r.debt_wallet_id = p_wallet and r.occurred_on between p_from and p_to
    group by r.occurred_on
  ), days as (
    select p_from + g as day,
      o.balance + sum(coalesce(mv.amount, 0)) over w as balance,
      o.interest + sum(coalesce(ch.amount, 0) - coalesce(rp.amount, 0)) over w as interest
    from pg_catalog.generate_series(0, p_to - p_from) g
    cross join opening o
    left join mv on mv.day = p_from + g
    left join ch on ch.day = p_from + g
    left join rp on rp.day = p_from + g
    window w as (order by g)
  ), samples as (
    select d.day, t.id as terms_id, t.rate, t.rate_period, t.compounding,
      greatest(0, case t.compounding when 'compound' then -d.balance else -d.balance - d.interest end) as base
    from days d
    cross join lateral (select dt.id, dt.rate, dt.rate_period, dt.compounding from public.debt_terms dt
      where dt.user_id = p_user and dt.wallet_id = p_wallet and dt.effective_from <= d.day
      order by dt.effective_from desc limit 1) t
  )
  select coalesce(sum(s.base * s.rate * case s.rate_period when 'monthly' then 12 else 1 end), 0),
    coalesce(jsonb_agg(jsonb_build_object('day', s.day, 'base', s.base, 'termsId', s.terms_id, 'rate', s.rate,
      'ratePeriod', s.rate_period, 'compounding', s.compounding) order by s.day), '[]'::jsonb)
  from samples s;
$$;

-- Unposted accrual (numerator + carried remainder) from the end of the last charged period through yesterday.
create function finance_private.debt_accrued(p_user uuid, p_wallet uuid, p_today date) returns numeric
language plpgsql stable set search_path = '' as $$
declare
  v_start date;
  v_carry numeric := 0;
  v_num numeric;
begin
  select c.period_end + 1, c.carry_out into v_start, v_carry
  from public.debt_interest_charges c where c.user_id = p_user and c.wallet_id = p_wallet
  order by c.period_end desc limit 1;
  if not found then
    select a.opened_on into v_start from public.debt_accounts a where a.user_id = p_user and a.wallet_id = p_wallet;
    v_carry := 0;
  end if;
  if v_start is null or v_start > p_today - 1 then return v_carry; end if;
  select d.numerator into v_num from finance_private.debt_interest(p_user, p_wallet, v_start, p_today - 1) d;
  return v_num + v_carry;
end;
$$;

-- Last date whose statement or charge can no longer be influenced by new terms.
create function finance_private.debt_closed_through(p_user uuid, p_wallet uuid) returns date
language sql stable set search_path = '' as $$
  select greatest(a.opened_on - 1,
    coalesce((select max(s.statement_date) from public.debt_statements s where s.user_id = p_user and s.wallet_id = p_wallet), a.opened_on - 1),
    coalesce((select max(c.period_end) from public.debt_interest_charges c where c.user_id = p_user and c.wallet_id = p_wallet), a.opened_on - 1))
  from public.debt_accounts a where a.user_id = p_user and a.wallet_id = p_wallet;
$$;

-- ---------------------------------------------------------------------------
-- Catch-up: interest charges and statements for every completed period
-- ---------------------------------------------------------------------------
create function finance_private.catch_up_debt_wallet(p_user uuid, p_wallet uuid, p_today date)
returns integer language plpgsql set search_path = '' as $$
declare
  v_acc public.debt_accounts;
  v_start date;
  v_carry numeric;
  v_freq text;
  v_s date;
  v_due date;
  v_post date;
  v_stmt public.debt_statements;
  v_stmt_id uuid;
  v_pos record;
  v_paid bigint;
  v_num numeric;
  v_calc jsonb;
  v_amount bigint;
  v_status text;
  v_carry_out numeric;
  v_charge uuid;
  v_waived boolean;
  v_last date;
  v_count integer := 0;
begin
  perform finance_private.lock_owner(p_user);
  perform 1 from public.wallets w where w.id = p_wallet and w.user_id = p_user for update;
  select * into v_acc from public.debt_accounts a where a.user_id = p_user and a.wallet_id = p_wallet;
  if not found then return 0; end if;

  while v_count < 400 loop
    select c.period_end + 1, c.carry_out into v_start, v_carry
    from public.debt_interest_charges c where c.user_id = p_user and c.wallet_id = p_wallet
    order by c.period_end desc limit 1;
    if not found then
      v_start := v_acc.opened_on;
      v_carry := 0;
    end if;
    select t.posting_frequency into v_freq from public.debt_terms t
    where t.user_id = p_user and t.wallet_id = p_wallet and t.effective_from <= v_start
    order by t.effective_from desc limit 1;
    exit when v_freq is null;

    v_stmt_id := null;
    v_waived := false;
    if v_freq = 'daily' then
      v_s := v_start;
      v_post := v_start + 1;
      exit when v_post > p_today;
    else
      v_s := finance_private.debt_month_date(v_start, v_acc.statement_day);
      exit when v_s >= p_today;
      v_due := least(finance_private.debt_month_date(v_s + 1, v_acc.due_day),
                     finance_private.debt_month_date(v_s + 1, v_acc.statement_day));
      select * into v_stmt from public.debt_statements s
      where s.user_id = p_user and s.wallet_id = p_wallet and s.statement_date = v_s;
      if not found then
        select * into v_pos from finance_private.debt_position(p_user, p_wallet, v_s);
        insert into public.debt_statements (user_id, wallet_id, cycle_start, statement_date, due_date,
          statement_balance, outstanding_interest)
        values (p_user, p_wallet, v_start, v_s, v_due, greatest(v_pos.liability, 0), greatest(v_pos.charged_interest, 0))
        returning * into v_stmt;
      end if;
      v_stmt_id := v_stmt.id;
      v_post := case when v_acc.grace_if_paid_in_full then v_stmt.due_date + 1 else v_s + 1 end;
      exit when v_post > p_today;
      if v_acc.grace_if_paid_in_full then
        select coalesce(sum(case t.type when 'transfer_in' then t.amount else -t.amount end), 0) into v_paid
        from public.transactions t
        where t.user_id = p_user and t.wallet_id = p_wallet and t.debt_repayment_id is not null
          and t.occurred_on > v_s and t.occurred_on <= v_stmt.due_date;
        v_waived := v_paid >= v_stmt.statement_balance;
      end if;
    end if;

    select d.numerator, d.calculation into v_num, v_calc from finance_private.debt_interest(p_user, p_wallet, v_start, v_s) d;
    if v_waived then
      v_amount := 0; v_status := 'waived'; v_carry_out := v_carry;
    else
      v_amount := finance_private.round_interest(v_num + v_carry)::bigint;
      v_status := case when v_amount > 0 then 'charged' else 'zero' end;
      v_carry_out := v_num + v_carry - v_amount::numeric * 36500;
    end if;

    insert into public.debt_interest_charges (user_id, wallet_id, statement_id, period_start, period_end, posted_on,
      status, amount, numerator, carry_in, carry_out, calculation)
    values (p_user, p_wallet, v_stmt_id, v_start, v_s, v_post, v_status, v_amount, v_num, v_carry, v_carry_out, v_calc)
    returning id into v_charge;
    if v_amount > 0 then
      insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, category_id, debt_charge_id)
      values (p_user, p_wallet, 'expense', v_amount, v_post,
        (select c.id from public.categories c where c.user_id = p_user and c.system_key = 'interest_expense'), v_charge);
    end if;
    v_count := v_count + 1;
  end loop;

  if v_count < 400 then
    loop
      select max(s.statement_date) into v_last from public.debt_statements s
      where s.user_id = p_user and s.wallet_id = p_wallet;
      v_start := coalesce(v_last + 1, v_acc.opened_on);
      v_s := finance_private.debt_month_date(v_start, v_acc.statement_day);
      exit when v_s >= p_today;
      v_due := least(finance_private.debt_month_date(v_s + 1, v_acc.due_day),
                     finance_private.debt_month_date(v_s + 1, v_acc.statement_day));
      select * into v_pos from finance_private.debt_position(p_user, p_wallet, v_s);
      insert into public.debt_statements (user_id, wallet_id, cycle_start, statement_date, due_date,
        statement_balance, outstanding_interest)
      values (p_user, p_wallet, v_start, v_s, v_due, greatest(v_pos.liability, 0), greatest(v_pos.charged_interest, 0));
      v_count := v_count + 1;
    end loop;
  end if;
  return v_count;
end;
$$;

create function finance_private.catch_up_debts(p_user uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  v_wallet uuid;
  v_count integer := 0;
  v_today date;
begin
  perform finance_private.lock_owner(p_user);
  v_today := finance_private.today(p_user);
  for v_wallet in select a.wallet_id from public.debt_accounts a join public.wallets w on w.id = a.wallet_id
    where a.user_id = p_user and w.archived_at is null order by a.wallet_id loop
    v_count := v_count + finance_private.catch_up_debt_wallet(p_user, v_wallet, v_today);
  end loop;
  return v_count;
end;
$$;

-- True while the next catch-up step would still write a statement or an interest charge. It inspects the next
-- period directly, so reaching the per-call limit of 400 steps exactly is not mistaken for "still pending".
create function finance_private.debt_catch_up_pending(p_user uuid, p_wallet uuid, p_today date) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  v_acc public.debt_accounts;
  v_start date;
  v_freq text;
  v_s date;
  v_due date;
  v_post date;
  v_last date;
begin
  select * into v_acc from public.debt_accounts a where a.user_id = p_user and a.wallet_id = p_wallet;
  if not found then return false; end if;
  select c.period_end + 1 into v_start from public.debt_interest_charges c
  where c.user_id = p_user and c.wallet_id = p_wallet order by c.period_end desc limit 1;
  if not found then v_start := v_acc.opened_on; end if;
  select t.posting_frequency into v_freq from public.debt_terms t
  where t.user_id = p_user and t.wallet_id = p_wallet and t.effective_from <= v_start
  order by t.effective_from desc limit 1;
  if v_freq = 'daily' then
    if v_start + 1 <= p_today then return true; end if;
  elsif v_freq = 'monthly' then
    v_s := finance_private.debt_month_date(v_start, v_acc.statement_day);
    if v_s < p_today then
      select s.due_date into v_due from public.debt_statements s
      where s.user_id = p_user and s.wallet_id = p_wallet and s.statement_date = v_s;
      if not found then
        v_due := least(finance_private.debt_month_date(v_s + 1, v_acc.due_day),
                       finance_private.debt_month_date(v_s + 1, v_acc.statement_day));
      end if;
      v_post := case when v_acc.grace_if_paid_in_full then v_due + 1 else v_s + 1 end;
      if v_post <= p_today then return true; end if;
    end if;
  end if;
  select max(s.statement_date) into v_last from public.debt_statements s
  where s.user_id = p_user and s.wallet_id = p_wallet;
  return finance_private.debt_month_date(coalesce(v_last + 1, v_acc.opened_on), v_acc.statement_day) < p_today;
end;
$$;

create function finance_private.debts_pending(p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.debt_accounts a join public.wallets w on w.id = a.wallet_id and w.user_id = a.user_id
    where a.user_id = p_user and w.archived_at is null
      and finance_private.debt_catch_up_pending(p_user, a.wallet_id, finance_private.today(p_user))
  );
$$;

-- `pending` is true when the per-call limit left statements or interest charges unwritten, so callers must not
-- treat debt figures as current.
create function public.catch_up_debts() returns table (processed integer, pending boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.current_user_id_or_raise();
  v_processed integer;
  v_pending boolean;
begin
  v_processed := finance_private.catch_up_debts(v_user);
  v_pending := finance_private.debts_pending(v_user);
  return query select v_processed, v_pending;
end;
$$;

-- ---------------------------------------------------------------------------
-- Wallet guard: managed debt wallets cannot change type/opening balance or be archived while indebted.
-- ---------------------------------------------------------------------------
create or replace function public.wallets_guard_immutable() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_pos record;
  v_today date;
begin
  if new.currency is distinct from old.currency then
    raise exception 'Wallet currency cannot be changed' using errcode = '23514';
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'Wallet owner cannot be changed' using errcode = '23514';
  end if;
  if (new.type, new.opening_balance) is distinct from (old.type, old.opening_balance) and exists (
    select 1 from public.interest_terms t where t.wallet_id = old.id and t.user_id = old.user_id
  ) then
    raise exception 'Wallet type and opening balance cannot change after interest is configured' using errcode = '23514';
  end if;
  if new.archived_at is distinct from old.archived_at and exists (
    select 1 from public.interest_terms t where t.wallet_id = old.id and t.user_id = old.user_id
  ) then
    raise exception 'Interest wallet cannot be archived or restored' using errcode = '23514';
  end if;
  if exists (select 1 from public.debt_accounts a where a.wallet_id = old.id and a.user_id = old.user_id) then
    if (new.type, new.opening_balance) is distinct from (old.type, old.opening_balance) then
      raise exception 'Debt wallet type and opening balance cannot be changed' using errcode = '23514';
    end if;
    if new.archived_at is not null and old.archived_at is null then
      v_today := finance_private.today(old.user_id);
      select * into v_pos from finance_private.debt_position(old.user_id, old.id, v_today);
      if v_pos.liability <> 0 or v_pos.charged_interest <> 0
         or finance_private.round_interest(finance_private.debt_accrued(old.user_id, old.id, v_today)) > 0 then
        raise exception 'Debt wallet cannot be archived while debt or accrued interest remains' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------
create function public.create_debt_account(p_name text, p_type text, p_opening_debt bigint, p_creditor text,
  p_credit_limit bigint, p_opened_on date, p_statement_day integer, p_due_day integer, p_grace boolean,
  p_rate numeric, p_rate_period text, p_compounding text, p_posting_frequency text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_today date;
  v_wallet uuid;
begin
  v_user := public.current_user_id_or_raise();
  perform finance_private.lock_owner(v_user);
  v_today := finance_private.today(v_user);
  if p_type not in ('credit_card','pay_later') then
    raise exception 'Debt wallet must be a credit card or pay later' using errcode = '23514';
  end if;
  if p_opening_debt is null or p_opening_debt < 0 or p_opening_debt > 9007199254740991 then
    raise exception 'Invalid opening debt' using errcode = '23514';
  end if;
  if p_opened_on is null or not isfinite(p_opened_on) or p_opened_on > v_today or p_opened_on < v_today - 366 then
    raise exception 'Invalid debt start date' using errcode = '23514';
  end if;
  if p_statement_day is null or p_due_day is null or p_statement_day not between 1 and 31 or p_due_day not between 1 and 31 then
    raise exception 'Invalid statement or due day' using errcode = '23514';
  end if;
  if p_grace is null or p_rate_period not in ('monthly','annual') or p_compounding not in ('simple','compound')
     or p_posting_frequency not in ('daily','monthly')
     or p_rate is null or p_rate < 0 or p_rate > 100 or scale(p_rate) > 6 then
    raise exception 'Invalid interest terms' using errcode = '23514';
  end if;
  if p_grace and p_posting_frequency <> 'monthly' then
    raise exception 'Grace period requires monthly interest posting' using errcode = '23514';
  end if;
  insert into public.wallets (user_id, name, type, currency, opening_balance)
  values (v_user, p_name, p_type, 'VND', -p_opening_debt) returning id into v_wallet;
  insert into public.debt_accounts (user_id, wallet_id, creditor, credit_limit, opened_on, statement_day, due_day, grace_if_paid_in_full)
  values (v_user, v_wallet, nullif(btrim(p_creditor), ''), p_credit_limit, p_opened_on, p_statement_day, p_due_day, p_grace);
  insert into public.debt_terms (user_id, wallet_id, effective_from, rate, rate_period, compounding, posting_frequency)
  values (v_user, v_wallet, p_opened_on, p_rate, p_rate_period, p_compounding, p_posting_frequency);
  return v_wallet;
end;
$$;

create function public.update_debt_account(p_wallet_id uuid, p_creditor text, p_credit_limit bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  v_user := public.current_user_id_or_raise();
  perform finance_private.lock_owner(v_user);
  update public.debt_accounts set creditor = nullif(btrim(p_creditor), ''), credit_limit = p_credit_limit
  where user_id = v_user and wallet_id = p_wallet_id;
  if not found then raise exception 'Debt account not found' using errcode = 'P0002'; end if;
end;
$$;

create function public.set_debt_terms(p_wallet_id uuid, p_effective_from date, p_rate numeric,
  p_rate_period text, p_compounding text, p_posting_frequency text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_today date;
  v_wallet public.wallets;
  v_acc public.debt_accounts;
  v_latest public.debt_terms;
  v_closed date;
  v_last_charge date;
  v_last_statement date;
  v_id uuid;
begin
  v_user := public.current_user_id_or_raise();
  perform finance_private.lock_owner(v_user);
  select * into v_wallet from public.wallets w where w.user_id = v_user and w.id = p_wallet_id for update;
  select * into v_acc from public.debt_accounts a where a.user_id = v_user and a.wallet_id = p_wallet_id;
  if v_wallet.id is null or v_acc.id is null then
    raise exception 'Debt account not found' using errcode = 'P0002';
  end if;
  if v_wallet.archived_at is not null then raise exception 'Wallet is archived' using errcode = '23514'; end if;
  v_today := finance_private.today(v_user);
  if p_rate_period not in ('monthly','annual') or p_compounding not in ('simple','compound')
     or p_posting_frequency not in ('daily','monthly')
     or p_rate is null or p_rate < 0 or p_rate > 100 or scale(p_rate) > 6 then
    raise exception 'Invalid interest terms' using errcode = '23514';
  end if;
  if v_acc.grace_if_paid_in_full and p_posting_frequency <> 'monthly' then
    raise exception 'Grace period requires monthly interest posting' using errcode = '23514';
  end if;
  perform finance_private.catch_up_debt_wallet(v_user, p_wallet_id, v_today);
  if finance_private.debt_catch_up_pending(v_user, p_wallet_id, v_today) then
    raise exception 'Interest catch-up incomplete' using errcode = '40001';
  end if;
  v_closed := finance_private.debt_closed_through(v_user, p_wallet_id);
  select * into v_latest from public.debt_terms t where t.user_id = v_user and t.wallet_id = p_wallet_id
    order by t.effective_from desc limit 1;
  if p_effective_from is null or p_effective_from > v_today or p_effective_from <= v_closed
     or p_effective_from <= v_latest.effective_from then
    raise exception 'Debt terms must start after the last closed period and the latest terms, and not in the future'
      using errcode = '23514';
  end if;
  if (p_compounding, p_posting_frequency) is distinct from (v_latest.compounding, v_latest.posting_frequency) then
    select max(c.period_end) into v_last_charge from public.debt_interest_charges c
      where c.user_id = v_user and c.wallet_id = p_wallet_id;
    select max(s.statement_date) into v_last_statement from public.debt_statements s
      where s.user_id = v_user and s.wallet_id = p_wallet_id;
    if p_effective_from <> v_closed + 1
       or coalesce(v_last_statement, v_acc.opened_on - 1) > coalesce(v_last_charge, v_acc.opened_on - 1) then
      raise exception 'Compounding and posting frequency can only change at the start of a settled period'
        using errcode = '23514';
    end if;
  end if;
  insert into public.debt_terms (user_id, wallet_id, effective_from, rate, rate_period, compounding, posting_frequency)
  values (v_user, p_wallet_id, p_effective_from, p_rate, p_rate_period, p_compounding, p_posting_frequency)
  returning id into v_id;
  return v_id;
end;
$$;

create function finance_private.repayment_available(p_user uuid, p_wallet uuid, p_today date) returns numeric
language sql stable set search_path = '' as $$
  with future as (
    select sum(sum(t.signed_amount)) over (order by t.occurred_on) as running
    from public.transactions t where t.user_id = p_user and t.wallet_id = p_wallet and t.occurred_on > p_today
    group by t.occurred_on
  )
  select w.opening_balance + coalesce(sum(t.signed_amount),0) + least(0,coalesce((select min(running) from future),0))
  from public.wallets w left join public.transactions t
    on t.user_id = w.user_id and t.wallet_id = w.id and t.occurred_on <= p_today
  where w.user_id = p_user and w.id = p_wallet group by w.id;
$$;

create function public.debt_repayment_sources() returns table(id uuid,name text,balance bigint)
language sql stable security definer set search_path = '' as $$
  with caller as (select public.current_user_id_or_raise() as uid)
  select w.id,w.name,least(9007199254740991,greatest(0,finance_private.repayment_available(c.uid,w.id,finance_private.today(c.uid))))::bigint
  from caller c join public.wallets w on w.user_id = c.uid
  where w.archived_at is null and w.currency = 'VND' and w.type not in ('savings','credit_card','pay_later')
  order by w.name,w.id;
$$;

create function public.create_debt_repayment(p_source_wallet_id uuid, p_debt_wallet_id uuid, p_amount bigint,
  p_principal bigint, p_interest bigint, p_occurred_on date, p_note text default null,
  p_idempotency_key text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_today date;
  v_id uuid;
  v_existing public.debt_repayments;
  v_src public.wallets;
  v_debt public.wallets;
  v_pos record;
  v_note text := nullif(btrim(p_note), '');
begin
  v_user := public.current_user_id_or_raise();
  perform finance_private.lock_owner(v_user);
  if p_amount is null or p_principal is null or p_interest is null or p_amount <= 0 or p_principal < 0 or p_interest < 0 then
    raise exception 'Repayment amounts must be positive' using errcode = '23514';
  end if;
  if p_principal::numeric + p_interest <> p_amount then
    raise exception 'Repayment allocation mismatch' using errcode = '23514';
  end if;
  if p_source_wallet_id = p_debt_wallet_id then
    raise exception 'Source and debt wallets must differ' using errcode = '23514';
  end if;
  if p_idempotency_key is not null then
    select * into v_existing from public.debt_repayments r where r.user_id = v_user and r.idempotency_key = p_idempotency_key;
    if found then
      if (v_existing.source_wallet_id, v_existing.debt_wallet_id, v_existing.amount, v_existing.principal_amount,
          v_existing.interest_amount, v_existing.occurred_on, v_existing.note)
         is distinct from (p_source_wallet_id, p_debt_wallet_id, p_amount, p_principal, p_interest, p_occurred_on, v_note) then
        raise exception 'Repayment key already used for a different request' using errcode = '23505';
      end if;
      return v_existing.id;
    end if;
  end if;
  v_today := finance_private.today(v_user);
  if p_occurred_on is distinct from v_today then
    raise exception 'Repayments must be dated today' using errcode = '23514';
  end if;

  perform 1 from public.wallets w where w.user_id = v_user and w.id in (p_source_wallet_id, p_debt_wallet_id)
    order by w.id for update;
  select * into v_src from public.wallets w where w.user_id = v_user and w.id = p_source_wallet_id;
  if not found then raise exception 'Wallet not found' using errcode = 'P0002'; end if;
  select * into v_debt from public.wallets w where w.user_id = v_user and w.id = p_debt_wallet_id;
  if not found then raise exception 'Wallet not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.debt_accounts a where a.wallet_id = p_debt_wallet_id and a.user_id = v_user) then
    raise exception 'Wallet is not a debt account' using errcode = '23514';
  end if;
  if v_src.archived_at is not null or v_debt.archived_at is not null then
    raise exception 'Wallet is archived' using errcode = '23514';
  end if;
  if v_src.type in ('savings','credit_card','pay_later') or v_src.currency <> 'VND' or v_debt.currency <> 'VND'
     or exists (select 1 from public.debt_accounts a where a.wallet_id = p_source_wallet_id and a.user_id = v_user) then
    raise exception 'Repayment source not allowed' using errcode = '23514';
  end if;

  perform finance_private.catch_up_debt_wallet(v_user, p_debt_wallet_id, v_today);
  if finance_private.debt_catch_up_pending(v_user, p_debt_wallet_id, v_today) then
    raise exception 'Interest catch-up incomplete' using errcode = '40001';
  end if;
  select * into v_pos from finance_private.debt_position(v_user, p_debt_wallet_id, v_today);
  if p_interest > greatest(v_pos.charged_interest, 0) then
    raise exception 'Interest exceeds charged interest' using errcode = '23514';
  end if;
  if p_principal > greatest(v_pos.principal, 0) then
    raise exception 'Principal exceeds outstanding principal' using errcode = '23514';
  end if;

  if p_amount > greatest(v_pos.liability, 0) then
    raise exception 'Repayment exceeds total outstanding debt' using errcode = '23514';
  end if;
  if finance_private.repayment_available(v_user,p_source_wallet_id,v_today) < p_amount then
    raise exception 'Insufficient funds' using errcode = '23514';
  end if;

  insert into public.debt_repayments (user_id, kind, source_wallet_id, debt_wallet_id, amount, principal_amount,
    interest_amount, occurred_on, note, idempotency_key)
  values (v_user, 'repayment', p_source_wallet_id, p_debt_wallet_id, p_amount, p_principal, p_interest, v_today,
    v_note, p_idempotency_key) returning id into v_id;
  insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, note, debt_repayment_id)
  values (v_user, p_source_wallet_id, 'transfer_out', p_amount, v_today, v_note, v_id),
         (v_user, p_debt_wallet_id, 'transfer_in', p_amount, v_today, v_note, v_id);
  return v_id;
end;
$$;

create function public.reverse_debt_repayment(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_today date;
  v_orig public.debt_repayments;
  v_id uuid;
  v_archived boolean;
begin
  v_user := public.current_user_id_or_raise();
  perform finance_private.lock_owner(v_user);
  select * into v_orig from public.debt_repayments r where r.id = p_id and r.user_id = v_user for update;
  if not found then raise exception 'Repayment not found' using errcode = 'P0002'; end if;
  if v_orig.kind <> 'repayment' then
    raise exception 'A reversal cannot be reversed' using errcode = '23514';
  end if;
  perform 1 from public.wallets w where w.user_id = v_user and w.id in (v_orig.source_wallet_id, v_orig.debt_wallet_id)
    order by w.id for update;
  select bool_or(w.archived_at is not null) into v_archived from public.wallets w
    where w.user_id = v_user and w.id in (v_orig.source_wallet_id, v_orig.debt_wallet_id);
  if v_archived then raise exception 'Wallet is archived' using errcode = '23514'; end if;
  if exists (select 1 from public.debt_repayments r where r.user_id = v_user and r.reversal_of_id = p_id) then
    raise exception 'Repayment already reversed' using errcode = '23514';
  end if;
  v_today := finance_private.today(v_user);
  perform finance_private.catch_up_debt_wallet(v_user, v_orig.debt_wallet_id, v_today);
  if finance_private.debt_catch_up_pending(v_user, v_orig.debt_wallet_id, v_today) then
    raise exception 'Interest catch-up incomplete' using errcode = '40001';
  end if;
  insert into public.debt_repayments (user_id, kind, source_wallet_id, debt_wallet_id, amount, principal_amount,
    interest_amount, occurred_on, note, reversal_of_id)
  values (v_user, 'reversal', v_orig.source_wallet_id, v_orig.debt_wallet_id, v_orig.amount, v_orig.principal_amount,
    v_orig.interest_amount, v_today, v_orig.note, p_id) returning id into v_id;
  insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, note, debt_repayment_id)
  values (v_user, v_orig.debt_wallet_id, 'transfer_out', v_orig.amount, v_today, v_orig.note, v_id),
         (v_user, v_orig.source_wallet_id, 'transfer_in', v_orig.amount, v_today, v_orig.note, v_id);
  return v_id;
end;
$$;

-- Statement rows with derived payment status. Overlap rule: a statement balance already includes every
-- earlier unpaid amount, so only payments dated after its statement date count toward it, up to the next
-- statement (or today for the latest). Status: paid (by due date), paid_late, partially_paid, unpaid, overdue.
create function finance_private.debt_statement_rows(p_user uuid, p_wallet uuid, p_today date)
returns table (id uuid, cycle_start date, statement_date date, due_date date, statement_balance bigint,
  outstanding_interest bigint, paid_by_due bigint, paid_in_cycle bigint, remaining bigint, status text,
  interest_status text, interest_amount bigint)
language sql stable set search_path = '' as $$
  with s as (
    select st.*, lead(st.statement_date) over (order by st.statement_date) as next_statement
    from public.debt_statements st where st.user_id = p_user and st.wallet_id = p_wallet
  ), p as (
    select s.*,
      coalesce((select sum(case t.type when 'transfer_in' then t.amount else -t.amount end) from public.transactions t
        where t.user_id = p_user and t.wallet_id = p_wallet and t.debt_repayment_id is not null
          and t.occurred_on > s.statement_date and t.occurred_on <= s.due_date), 0)::bigint as by_due,
      coalesce((select sum(case t.type when 'transfer_in' then t.amount else -t.amount end) from public.transactions t
        where t.user_id = p_user and t.wallet_id = p_wallet and t.debt_repayment_id is not null
          and t.occurred_on > s.statement_date and t.occurred_on <= coalesce(s.next_statement, p_today)), 0)::bigint as in_cycle
    from s
  )
  select p.id, p.cycle_start, p.statement_date, p.due_date, p.statement_balance, p.outstanding_interest,
    p.by_due, p.in_cycle, greatest(0, p.statement_balance - greatest(p.in_cycle, 0))::bigint,
    case when p.by_due >= p.statement_balance then 'paid'
      when p.in_cycle >= p.statement_balance then 'paid_late'
      when p_today > p.due_date then 'overdue'
      when p.by_due > 0 then 'partially_paid'
      else 'unpaid' end,
    (select c.status from public.debt_interest_charges c
      where c.user_id = p_user and c.wallet_id = p_wallet and c.statement_id = p.id),
    (select c.amount from public.debt_interest_charges c
      where c.user_id = p_user and c.wallet_id = p_wallet and c.statement_id = p.id)
  from p order by p.statement_date desc;
$$;

create function public.debt_statements(p_wallet_id uuid)
returns table (id uuid, cycle_start date, statement_date date, due_date date, statement_balance bigint,
  outstanding_interest bigint, paid_by_due bigint, paid_in_cycle bigint, remaining bigint, status text,
  interest_status text, interest_amount bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := public.current_user_id_or_raise();
begin
  if not exists (select 1 from public.debt_accounts a where a.wallet_id = p_wallet_id and a.user_id = v_user) then
    raise exception 'Debt account not found' using errcode = 'P0002';
  end if;
  return query select * from finance_private.debt_statement_rows(v_user, p_wallet_id, finance_private.today(v_user));
end;
$$;

-- Current collections uses the newest past-due statement and all subsequent repayments.
-- The next statement can already include that balance, so present the two figures separately.
-- `catch_up_pending` marks accounts whose statements or interest are not yet written, so due and overdue
-- amounts of 0 there mean "not determined yet" rather than "nothing to pay".
create function public.debt_overview()
returns table (wallet_id uuid, name text, type text, archived_at timestamptz, creditor text, credit_limit bigint,
  opened_on date, statement_day smallint, due_day smallint, grace_if_paid_in_full boolean, rate numeric,
  rate_period text, compounding text, posting_frequency text, outstanding bigint, principal bigint,
  charged_interest bigint, accrued_interest bigint, closed_through date, next_statement_date date,
  next_due_date date, next_due_amount bigint, overdue_amount bigint, status text, catch_up_pending boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := public.current_user_id_or_raise();
  v_today date := finance_private.today(v_user);
begin
  return query
  select w.id, w.name, w.type, w.archived_at, a.creditor, a.credit_limit, a.opened_on, a.statement_day, a.due_day,
    a.grace_if_paid_in_full, tm.rate, tm.rate_period, tm.compounding, tm.posting_frequency,
    pos.liability, pos.principal, pos.charged_interest, acc.v,
    finance_private.debt_closed_through(v_user, a.wallet_id),
    finance_private.debt_month_date(coalesce((select max(s.statement_date) from public.debt_statements s
      where s.user_id = v_user and s.wallet_id = a.wallet_id) + 1, a.opened_on), a.statement_day),
    nd.due_date, coalesce(nd.remaining, 0), coalesce(od.remaining, 0),
    case when w.archived_at is not null then 'closed'
      when pos.liability = 0 and pos.charged_interest = 0 and acc.v = 0 then 'paid_off' else 'active' end,
    w.archived_at is null and finance_private.debt_catch_up_pending(v_user, a.wallet_id, v_today)
  from public.debt_accounts a
  join public.wallets w on w.id = a.wallet_id and w.user_id = a.user_id
  cross join lateral finance_private.debt_position(v_user, a.wallet_id, v_today) pos
  cross join lateral (select finance_private.round_interest(finance_private.debt_accrued(v_user, a.wallet_id, v_today))::bigint as v) acc
  left join lateral (select t.rate, t.rate_period, t.compounding, t.posting_frequency from public.debt_terms t
    where t.user_id = v_user and t.wallet_id = a.wallet_id and t.effective_from <= v_today
    order by t.effective_from desc limit 1) tm on true
  left join lateral (select r.due_date, least(r.remaining, greatest(0, pos.liability)) as remaining
    from finance_private.debt_statement_rows(v_user, a.wallet_id, v_today) r
    where r.due_date >= v_today and r.remaining > 0 and pos.liability > 0 order by r.due_date limit 1) nd on true
  left join lateral (
    select least(greatest(0,pos.liability), greatest(0,s.statement_balance - greatest(0,coalesce((
      select sum(case r.kind when 'repayment' then r.amount else -r.amount end)
      from public.debt_repayments r where r.user_id = v_user and r.debt_wallet_id = a.wallet_id
        and r.occurred_on > s.statement_date and r.occurred_on <= v_today
    ),0))))::bigint as remaining
    from public.debt_statements s where s.user_id = v_user and s.wallet_id = a.wallet_id and s.due_date < v_today
    order by s.statement_date desc limit 1
  ) od on true
  where a.user_id = v_user
  order by w.created_at, w.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on all functions in schema finance_private from public, anon, authenticated, service_role;
revoke all on function public.catch_up_debts(),
  public.create_debt_account(text,text,bigint,text,bigint,date,integer,integer,boolean,numeric,text,text,text),
  public.update_debt_account(uuid,text,bigint), public.set_debt_terms(uuid,date,numeric,text,text,text),
  public.create_debt_repayment(uuid,uuid,bigint,bigint,bigint,date,text,text), public.reverse_debt_repayment(uuid),
  public.debt_statements(uuid), public.debt_overview(), public.debt_repayment_sources() from public, anon, authenticated, service_role;
revoke all on function public.wallets_guard_immutable() from public, anon;
grant execute on function public.catch_up_debts(),
  public.create_debt_account(text,text,bigint,text,bigint,date,integer,integer,boolean,numeric,text,text,text),
  public.update_debt_account(uuid,text,bigint), public.set_debt_terms(uuid,date,numeric,text,text,text),
  public.create_debt_repayment(uuid,uuid,bigint,bigint,bigint,date,text,text), public.reverse_debt_repayment(uuid),
  public.debt_statements(uuid), public.debt_overview(), public.debt_repayment_sources() to authenticated;
