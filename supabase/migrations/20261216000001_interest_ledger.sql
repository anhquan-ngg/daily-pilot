create schema finance_private;
revoke all on schema finance_private from public, anon, authenticated;

alter table public.wallets drop constraint wallets_type_check;
alter table public.wallets add constraint wallets_type_check
  check (type in ('cash','bank','e_wallet','savings','credit_card','pay_later','other'));

create table public.interest_terms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null,
  effective_from date not null check (isfinite(effective_from)),
  enabled boolean not null,
  rate numeric not null check (rate between 0 and 100 and scale(rate) <= 6),
  rate_period text not null check (rate_period in ('monthly','annual')),
  balance_method text not null check (balance_method in ('daily_balance','period_end_balance')),
  posting_frequency text not null check (posting_frequency in ('daily','monthly')),
  created_at timestamptz not null default now(),
  unique (id, user_id), unique (wallet_id, effective_from),
  foreign key (wallet_id, user_id) references public.wallets(id, user_id) on delete restrict
);
create index interest_terms_user_idx on public.interest_terms(user_id, wallet_id);

create table public.interest_postings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  wallet_id uuid not null,
  period_start date not null,
  period_end date not null,
  posted_on date not null,
  amount bigint not null check (amount between 0 and 9007199254740991),
  calculation jsonb not null,
  numerator numeric not null,
  carry_in numeric not null,
  carry_out numeric not null,
  reversal_of_id uuid unique,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (period_start <= period_end and period_end < posted_on),
  foreign key (wallet_id, user_id) references public.wallets(id, user_id) on delete restrict,
  foreign key (reversal_of_id, user_id) references public.interest_postings(id, user_id) on delete restrict
);
create index interest_postings_wallet_period_idx on public.interest_postings(wallet_id, period_end desc);
create index interest_postings_user_idx on public.interest_postings(user_id, wallet_id);

alter table public.interest_terms enable row level security;
alter table public.interest_postings enable row level security;
revoke all on public.interest_terms, public.interest_postings from public, anon, authenticated;
grant select on public.interest_terms, public.interest_postings to authenticated;
create policy interest_terms_read on public.interest_terms for select to authenticated using (user_id = (select auth.uid()));
create policy interest_postings_read on public.interest_postings for select to authenticated using (user_id = (select auth.uid()));

alter table public.transactions add column interest_posting_id uuid unique;
alter table public.transactions add foreign key (interest_posting_id, user_id)
  references public.interest_postings(id, user_id) on delete restrict;
alter table public.transactions add check (
  interest_posting_id is null or (type in ('income','expense') and refund_of_id is null)
);

create function finance_private.lock_owner(p_user uuid) returns void
language sql set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('finance:' || p_user::text, 0));
$$;

create function finance_private.assert_open(p_user uuid, p_wallet uuid, p_day date) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.interest_postings p
    where p.wallet_id = p_wallet and p.user_id = p_user and p.period_end >= p_day
      and p.reversal_of_id is null
      and not exists (select 1 from public.interest_postings r where r.reversal_of_id = p.id)
  ) then
    raise exception 'Interest period closed' using errcode = '23514';
  end if;
end;
$$;

create function finance_private.guard_ledger() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    if old.interest_posting_id is not null then
      raise exception 'System transaction cannot be changed' using errcode = '23514';
    end if;
    if tg_op = 'DELETE' then
      perform finance_private.assert_open(old.user_id, old.wallet_id, old.occurred_on);
      return old;
    end if;
    if (old.wallet_id, old.occurred_on, old.amount) is distinct from (new.wallet_id, new.occurred_on, new.amount) then
      perform finance_private.assert_open(old.user_id, old.wallet_id, old.occurred_on);
    else
      return new;
    end if;
  end if;
  if new.interest_posting_id is null then
    perform finance_private.assert_open(new.user_id, new.wallet_id, new.occurred_on);
  end if;
  return new;
end;
$$;
create trigger transactions_guard_finance before insert or update or delete on public.transactions
for each row execute function finance_private.guard_ledger();

create or replace function public.wallets_guard_immutable() returns trigger
language plpgsql set search_path = '' as $$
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
  return new;
end;
$$;

-- Keep the original RPC logic and signatures behind one lock shared by legacy and scheduled writes.
alter function public.create_transaction(uuid,text,bigint,date,uuid,text,text,uuid,text) set schema finance_private;
alter function public.update_transaction(uuid,uuid,bigint,date,uuid,text,text) set schema finance_private;
alter function public.delete_transaction(uuid) set schema finance_private;
alter function public.create_transfer(uuid,uuid,bigint,date,text,text) set schema finance_private;
alter function public.update_transfer(uuid,uuid,uuid,bigint,date,text) set schema finance_private;
alter function public.delete_transfer(uuid) set schema finance_private;

create function public.create_transaction(p_wallet_id uuid,p_type text,p_amount bigint,p_occurred_on date,
  p_category_id uuid default null,p_description text default null,p_note text default null,
  p_refund_of_id uuid default null,p_idempotency_key text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.lock_owner(public.current_user_id_or_raise());
  return finance_private.create_transaction(p_wallet_id,p_type,p_amount,p_occurred_on,p_category_id,p_description,p_note,p_refund_of_id,p_idempotency_key);
end;
$$;
create function public.update_transaction(p_id uuid,p_wallet_id uuid,p_amount bigint,p_occurred_on date,
  p_category_id uuid default null,p_description text default null,p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.lock_owner(public.current_user_id_or_raise());
  perform finance_private.update_transaction(p_id,p_wallet_id,p_amount,p_occurred_on,p_category_id,p_description,p_note);
end;
$$;
create function public.delete_transaction(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.lock_owner(public.current_user_id_or_raise());
  perform finance_private.delete_transaction(p_id);
end;
$$;
create function public.create_transfer(p_from_wallet_id uuid,p_to_wallet_id uuid,p_amount bigint,p_occurred_on date,
  p_note text default null,p_idempotency_key text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.lock_owner(public.current_user_id_or_raise());
  return finance_private.create_transfer(p_from_wallet_id,p_to_wallet_id,p_amount,p_occurred_on,p_note,p_idempotency_key);
end;
$$;
create function public.update_transfer(p_id uuid,p_from_wallet_id uuid,p_to_wallet_id uuid,p_amount bigint,p_occurred_on date,
  p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.lock_owner(public.current_user_id_or_raise());
  perform finance_private.update_transfer(p_id,p_from_wallet_id,p_to_wallet_id,p_amount,p_occurred_on,p_note);
end;
$$;
create function public.delete_transfer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform finance_private.lock_owner(public.current_user_id_or_raise());
  perform finance_private.delete_transfer(p_id);
end;
$$;

revoke all on all functions in schema finance_private from public, anon, authenticated, service_role;
revoke all on function public.create_transaction(uuid,text,bigint,date,uuid,text,text,uuid,text),
  public.update_transaction(uuid,uuid,bigint,date,uuid,text,text), public.delete_transaction(uuid),
  public.create_transfer(uuid,uuid,bigint,date,text,text), public.update_transfer(uuid,uuid,uuid,bigint,date,text),
  public.delete_transfer(uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_transaction(uuid,text,bigint,date,uuid,text,text,uuid,text),
  public.update_transaction(uuid,uuid,bigint,date,uuid,text,text), public.delete_transaction(uuid),
  public.create_transfer(uuid,uuid,bigint,date,text,text), public.update_transfer(uuid,uuid,uuid,bigint,date,text),
  public.delete_transfer(uuid) to authenticated;
