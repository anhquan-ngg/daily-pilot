create function finance_private.today(p_user uuid) returns date
language sql stable set search_path = '' as $$
  select (now() at time zone coalesce(
    (select timezone from public.user_preferences where user_id = p_user), 'Asia/Ho_Chi_Minh'
  ))::date;
$$;

create function finance_private.asset_interest(p_user uuid, p_wallet uuid, p_from date, p_to date, p_method text)
returns table (numerator numeric, calculation jsonb)
language sql stable set search_path = '' as $$
  with opening as (
    select w.opening_balance + coalesce(sum(t.signed_amount), 0) as balance
    from public.wallets w left join public.transactions t
      on t.wallet_id = w.id and t.user_id = w.user_id and t.occurred_on < p_from
    where w.user_id = p_user and w.id = p_wallet
    group by w.id
  ), movements as (
    select t.occurred_on, sum(t.signed_amount) as amount from public.transactions t
    where t.wallet_id = p_wallet and t.user_id = p_user and t.occurred_on between p_from and p_to
    group by t.occurred_on
  ), balances as (
    select p_from + d as day, o.balance + sum(coalesce(m.amount, 0)) over (order by d) as balance
    from pg_catalog.generate_series(0, p_to - p_from) d cross join opening o
    left join movements m on m.occurred_on = p_from + d
  ), samples as (
    select b.day, greatest(0, case when p_method = 'period_end_balance'
      then (select balance from balances where day = p_to) else b.balance end) as base,
      t.id as terms_id, t.rate, t.rate_period, t.enabled
    from balances b
    cross join lateral (select id, rate, rate_period, enabled from public.interest_terms t
      where t.user_id = p_user and t.wallet_id = p_wallet and t.effective_from <= b.day
      order by t.effective_from desc limit 1) t
  )
  select coalesce(sum(case when enabled then base * rate * case when rate_period = 'monthly' then 12 else 1 end else 0 end),0),
    coalesce(jsonb_agg(jsonb_build_object('day',day,'base',base,'termsId',terms_id,'rate',rate,'ratePeriod',rate_period,
      'method',p_method,'enabled',enabled) order by day), '[]'::jsonb)
  from samples;
$$;

-- Amount = half-up(numerator / 36500) for percentage rates; retain exact remainder in numerator units.
create function finance_private.round_interest(p_numerator numeric) returns numeric
language sql immutable strict set search_path = '' as $$
  select greatest(0, pg_catalog.div(p_numerator + 18250, 36500));
$$;

create function public.set_interest_terms(p_wallet_id uuid, p_effective_from date, p_enabled boolean,
  p_rate numeric, p_rate_period text, p_balance_method text, p_posting_frequency text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.current_user_id_or_raise();
  v_wallet public.wallets;
  v_latest public.interest_terms;
  v_id uuid;
begin
  perform finance_private.lock_owner(v_user);
  select * into v_wallet from public.wallets where user_id = v_user and id = p_wallet_id for update;
  if not found then raise exception 'Wallet not found' using errcode = 'P0002'; end if;
  if v_wallet.archived_at is not null then raise exception 'Wallet is archived' using errcode = '23514'; end if;
  if v_wallet.type not in ('bank','e_wallet','savings') or v_wallet.currency <> 'VND' then
    raise exception 'Wallet is not eligible for interest' using errcode = '23514';
  end if;
  if p_effective_from is null or not isfinite(p_effective_from) or
     p_effective_from < finance_private.today(v_user) - 366 then
    raise exception 'Invalid interest start date' using errcode = '23514';
  end if;
  perform finance_private.assert_open(v_user, p_wallet_id, p_effective_from);
  select * into v_latest from public.interest_terms where user_id = v_user and wallet_id = p_wallet_id
    order by effective_from desc limit 1;
  if found then
    if p_effective_from <= v_latest.effective_from then
      raise exception 'Interest terms must follow the latest version' using errcode = '23514';
    end if;
    if ((v_latest.posting_frequency = 'monthly' and
         (p_posting_frequency, p_balance_method) is distinct from (v_latest.posting_frequency, v_latest.balance_method))
        or (p_posting_frequency = 'monthly' and v_latest.posting_frequency = 'daily'))
        and extract(day from p_effective_from) <> 1 then
      raise exception 'Use the first day of a month to change the posting schedule or balance method' using errcode = '23514';
    end if;
  end if;
  insert into public.interest_terms (user_id,wallet_id,effective_from,enabled,rate,rate_period,balance_method,posting_frequency)
  values (v_user,p_wallet_id,p_effective_from,p_enabled,p_rate,p_rate_period,p_balance_method,p_posting_frequency)
  returning id into v_id;
  return v_id;
end;
$$;

create function finance_private.catch_up_asset_wallet(p_user uuid, p_wallet uuid, p_today date, p_limit integer)
returns integer language plpgsql set search_path = '' as $$
declare
  v_start date;
  v_end date;
  v_carry numeric := 0;
  v_amount bigint;
  v_count integer := 0;
  v_period record;
  v_terms public.interest_terms;
  v_id uuid;
begin
  select p.period_end + 1, p.carry_out into v_start, v_carry
  from public.interest_postings p
  where p.wallet_id = p_wallet and p.user_id = p_user and p.reversal_of_id is null
    and not exists (select 1 from public.interest_postings r where r.reversal_of_id = p.id)
  order by p.period_end desc limit 1;
  if not found then
    select min(effective_from) into v_start from public.interest_terms where user_id = p_user and wallet_id = p_wallet;
    v_carry := 0;
  end if;
  while v_start < p_today and v_count < p_limit loop
    select * into v_terms from public.interest_terms where user_id = p_user and wallet_id = p_wallet
      and effective_from <= v_start order by effective_from desc limit 1;
    v_end := case v_terms.posting_frequency when 'daily' then v_start
      else (date_trunc('month',v_start::timestamp) + interval '1 month - 1 day')::date end;
    exit when v_end >= p_today;
    select * into v_period from finance_private.asset_interest(p_user,p_wallet,v_start,v_end,v_terms.balance_method);
    v_amount := finance_private.round_interest(v_period.numerator + v_carry)::bigint;
    insert into public.interest_postings (user_id,wallet_id,period_start,period_end,posted_on,amount,calculation,numerator,carry_in,carry_out)
    values (p_user,p_wallet,v_start,v_end,v_end+1,v_amount,v_period.calculation,v_period.numerator,v_carry,
      v_period.numerator+v_carry-v_amount::numeric*36500) returning id, carry_out into v_id, v_carry;
    if v_amount > 0 then
      insert into public.transactions (user_id,wallet_id,type,amount,occurred_on,category_id,interest_posting_id)
      values (p_user,p_wallet,'income',v_amount,v_end+1,
        (select id from public.categories where user_id = p_user and system_key = 'interest_income'),v_id);
    end if;
    v_start := v_end + 1;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create function finance_private.catch_up(p_user uuid) returns integer
language plpgsql set search_path = '' as $$
declare
  v_wallet uuid;
  v_count integer := 0;
  v_today date := finance_private.today(p_user);
begin
  perform finance_private.lock_owner(p_user);
  for v_wallet in select distinct wallet_id from public.interest_terms where user_id = p_user order by wallet_id loop
    v_count := v_count + finance_private.catch_up_asset_wallet(p_user,v_wallet,v_today,62);
  end loop;
  return v_count;
end;
$$;

-- True while a completed period is still unposted (for example after a capped catch-up).
create function finance_private.asset_period_pending(p_user uuid, p_wallet uuid, p_today date) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  v_start date;
  v_freq text;
begin
  select p.period_end + 1 into v_start
  from public.interest_postings p
  where p.wallet_id = p_wallet and p.user_id = p_user and p.reversal_of_id is null
    and not exists (select 1 from public.interest_postings r where r.reversal_of_id = p.id)
  order by p.period_end desc limit 1;
  if not found then
    select min(t.effective_from) into v_start from public.interest_terms t where t.user_id = p_user and t.wallet_id = p_wallet;
  end if;
  if v_start is null or v_start >= p_today then return false; end if;
  select t.posting_frequency into v_freq from public.interest_terms t where t.user_id = p_user and t.wallet_id = p_wallet
    and t.effective_from <= v_start order by t.effective_from desc limit 1;
  return coalesce(case v_freq when 'daily' then v_start
    else (date_trunc('month',v_start::timestamp) + interval '1 month - 1 day')::date end < p_today, false);
end;
$$;

create function finance_private.catch_up_pending(p_user uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from (select distinct t.wallet_id from public.interest_terms t where t.user_id = p_user) w
    where finance_private.asset_period_pending(p_user, w.wallet_id, finance_private.today(p_user))
  );
$$;

-- `pending` is true when the per-wallet limit left periods unposted, so callers must not treat the data as current.
create function public.catch_up_interest() returns table (processed integer, pending boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.current_user_id_or_raise();
  v_processed integer;
  v_pending boolean;
begin
  v_processed := finance_private.catch_up(v_user);
  v_pending := finance_private.catch_up_pending(v_user);
  return query select v_processed, v_pending;
end;
$$;

create function public.preview_interest(p_wallet_id uuid) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := public.current_user_id_or_raise();
  v_start date;
  v_end date := finance_private.today(v_user)-1;
  v_carry numeric := 0;
  v_terms public.interest_terms;
begin
  if not exists (select 1 from public.wallets where id = p_wallet_id and user_id = v_user) then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;
  select p.period_end+1,p.carry_out into v_start,v_carry from public.interest_postings p
  where p.wallet_id = p_wallet_id and p.user_id = v_user and p.reversal_of_id is null
    and not exists (select 1 from public.interest_postings r where r.reversal_of_id = p.id)
  order by p.period_end desc limit 1;
  if not found then
    select min(effective_from) into v_start from public.interest_terms where wallet_id = p_wallet_id and user_id = v_user;
    v_carry := 0;
  end if;
  if v_start is null or v_start > v_end then return 0; end if;
  select * into v_terms from public.interest_terms where user_id = v_user and wallet_id = p_wallet_id
    and effective_from <= v_start order by effective_from desc limit 1;
  if v_terms.balance_method = 'period_end_balance' and v_terms.posting_frequency = 'monthly'
     and v_end < (date_trunc('month',v_start::timestamp) + interval '1 month - 1 day')::date then
    return null;
  end if;
  v_end := least(v_end,case v_terms.posting_frequency when 'daily' then v_start
    else (date_trunc('month',v_start::timestamp) + interval '1 month - 1 day')::date end);
  return (select finance_private.round_interest(numerator+v_carry)::bigint
    from finance_private.asset_interest(v_user,p_wallet_id,v_start,v_end,v_terms.balance_method));
end;
$$;

create function finance_private.reopen_interest_from(p_user uuid, p_wallet_id uuid, p_from date) returns integer
language plpgsql set search_path = '' as $$
declare
  v_user uuid := p_user;
  v_row public.interest_postings;
  v_id uuid;
  v_count integer := 0;
begin
  perform finance_private.lock_owner(v_user);
  if p_from is null or not isfinite(p_from) then raise exception 'Invalid date' using errcode = '23514'; end if;
  if not exists (select 1 from public.interest_terms where user_id = v_user and wallet_id = p_wallet_id) then
    raise exception 'Interest wallet not found' using errcode = 'P0002';
  end if;
  for v_row in select p.* from public.interest_postings p
    where user_id = v_user and wallet_id = p_wallet_id and period_end >= p_from and reversal_of_id is null
      and not exists (select 1 from public.interest_postings r where r.reversal_of_id = p.id)
    order by period_end desc
  loop
    insert into public.interest_postings(user_id,wallet_id,period_start,period_end,posted_on,amount,calculation,numerator,carry_in,carry_out,reversal_of_id)
    values (v_user,p_wallet_id,v_row.period_start,v_row.period_end,v_row.posted_on,v_row.amount,'[]',0,0,0,v_row.id)
    returning id into v_id;
    insert into public.transactions (user_id,wallet_id,type,amount,occurred_on,category_id,interest_posting_id)
    select user_id,wallet_id,'expense',amount,occurred_on,category_id,v_id
    from public.transactions where interest_posting_id = v_row.id;
    v_count := v_count + 1;
  end loop;
  -- Correct the ledger before requesting catch-up again; reopening and reposting in one call would prevent correction.
  return v_count;
end;
$$;

-- Protect immutable credits from the legacy refund operation.
create function finance_private.guard_system_refund() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.refund_of_id is not null and exists (select 1 from public.transactions
    where user_id = new.user_id and id = new.refund_of_id and interest_posting_id is not null) then
    raise exception 'System transactions cannot be refunded' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger transactions_guard_system_refund before insert or update on public.transactions
for each row execute function finance_private.guard_system_refund();

insert into public.categories(user_id,kind,name,system_key)
select id,'income','Interest income','interest_income' from public.profiles on conflict do nothing;

create function finance_private.seed_interest_category() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.categories(user_id,kind,name,system_key) values (new.id,'income','Interest income','interest_income');
  return new;
end;
$$;
create trigger profile_seed_interest after insert on public.profiles
for each row execute function finance_private.seed_interest_category();

revoke all on all functions in schema finance_private from public, anon, authenticated, service_role;
revoke all on function public.set_interest_terms(uuid,date,boolean,numeric,text,text,text), public.catch_up_interest(),
  public.preview_interest(uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_interest_terms(uuid,date,boolean,numeric,text,text,text), public.catch_up_interest(),
  public.preview_interest(uuid) to authenticated;
