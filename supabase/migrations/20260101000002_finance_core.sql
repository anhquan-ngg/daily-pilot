-- Finance core: wallets, categories, transactions (canonical ledger), transfers.
-- See docs/database/FINANCIAL_MODEL.md for the accounting semantics.
--
-- Money is stored as bigint minor units (VND has no minor unit => whole dong).
-- Amounts are capped at 2^53 - 1 so values survive the JSON/JavaScript boundary.

-- ---------------------------------------------------------------------------
-- Wallets
-- ---------------------------------------------------------------------------
create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  type text not null
    check (type in ('cash', 'bank', 'e_wallet', 'savings', 'credit_card', 'other')),
  currency text not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  opening_balance bigint not null default 0
    check (opening_balance between -9007199254740991 and 9007199254740991),
  icon text check (icon is null or char_length(icon) <= 40),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  description text check (description is null or char_length(description) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target for composite foreign keys that prove same-owner relationships.
  unique (id, user_id)
);

create unique index wallets_user_name_active_uq
  on public.wallets (user_id, lower(btrim(name))) where archived_at is null;
create index wallets_user_idx on public.wallets (user_id);

create trigger wallets_set_updated_at
  before update on public.wallets
  for each row execute function public.set_updated_at();

-- Currency and ownership are immutable once a wallet exists, otherwise
-- historical ledger entries would silently change meaning.
create or replace function public.wallets_guard_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency <> old.currency then
    raise exception 'Wallet currency cannot be changed' using errcode = '23514';
  end if;
  if new.user_id <> old.user_id then
    raise exception 'Wallet owner cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger wallets_guard_immutable
  before update on public.wallets
  for each row execute function public.wallets_guard_immutable();

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  -- Set for seeded defaults so the UI can translate them; null for custom ones.
  system_key text check (system_key is null or system_key ~ '^[a-z_]{1,40}$'),
  icon text check (icon is null or char_length(icon) <= 40),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index categories_user_kind_name_active_uq
  on public.categories (user_id, kind, lower(btrim(name))) where archived_at is null;
create unique index categories_user_system_key_uq
  on public.categories (user_id, system_key) where system_key is not null;
create index categories_user_idx on public.categories (user_id);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create or replace function public.seed_default_categories(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categories (user_id, kind, name, system_key, color)
  values
    (p_user_id, 'expense', 'Food & Drink',   'food',          '#f97316'),
    (p_user_id, 'expense', 'Transport',      'transport',     '#0ea5e9'),
    (p_user_id, 'expense', 'Housing',        'housing',       '#8b5cf6'),
    (p_user_id, 'expense', 'Utilities',      'utilities',     '#14b8a6'),
    (p_user_id, 'expense', 'Shopping',       'shopping',      '#ec4899'),
    (p_user_id, 'expense', 'Health',         'health',        '#ef4444'),
    (p_user_id, 'expense', 'Education',      'education',     '#6366f1'),
    (p_user_id, 'expense', 'Entertainment',  'entertainment', '#eab308'),
    (p_user_id, 'expense', 'Other expense',  'other_expense', '#64748b'),
    (p_user_id, 'income',  'Salary',         'salary',        '#22c55e'),
    (p_user_id, 'income',  'Bonus',          'bonus',         '#10b981'),
    (p_user_id, 'income',  'Other income',   'other_income',  '#64748b')
  on conflict do nothing;
$$;

revoke all on function public.seed_default_categories(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    lower(new.email),
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120), ''),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  insert into public.user_preferences (user_id) values (new.id);
  perform public.seed_default_categories(new.id);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Transfers (header row; the money movement lives in two ledger legs)
-- ---------------------------------------------------------------------------
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  from_wallet_id uuid not null,
  to_wallet_id uuid not null,
  amount bigint not null check (amount > 0 and amount <= 9007199254740991),
  occurred_on date not null,
  note text check (note is null or char_length(note) <= 1000),
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) between 8 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_wallet_id <> to_wallet_id),
  unique (id, user_id),
  foreign key (from_wallet_id, user_id) references public.wallets (id, user_id) on delete restrict,
  foreign key (to_wallet_id, user_id) references public.wallets (id, user_id) on delete restrict
);

create unique index transfers_user_idempotency_uq
  on public.transfers (user_id, idempotency_key) where idempotency_key is not null;
create index transfers_user_date_idx on public.transfers (user_id, occurred_on desc);
create index transfers_from_wallet_idx on public.transfers (from_wallet_id);
create index transfers_to_wallet_idx on public.transfers (to_wallet_id);

create trigger transfers_set_updated_at
  before update on public.transfers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Transactions: the canonical ledger. Every wallet balance derives from here.
--   income        money in, counted as income
--   expense       money out, counted as spending
--   transfer_in   money in from another wallet, never income
--   transfer_out  money out to another wallet, never spending
-- A refund is an `income` row with refund_of_id set; reports net it against
-- the original expense instead of counting it as income.
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  wallet_id uuid not null,
  type text not null check (type in ('income', 'expense', 'transfer_in', 'transfer_out')),
  amount bigint not null check (amount > 0 and amount <= 9007199254740991),
  signed_amount bigint generated always as (
    case when type in ('income', 'transfer_in') then amount else -amount end
  ) stored,
  occurred_on date not null,
  category_id uuid,
  description text check (description is null or char_length(description) <= 200),
  note text check (note is null or char_length(note) <= 1000),
  transfer_id uuid,
  refund_of_id uuid,
  idempotency_key text check (idempotency_key is null or char_length(idempotency_key) between 8 and 128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (id, user_id),
  foreign key (wallet_id, user_id) references public.wallets (id, user_id) on delete restrict,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete restrict,
  foreign key (transfer_id, user_id) references public.transfers (id, user_id) on delete cascade,
  foreign key (refund_of_id, user_id) references public.transactions (id, user_id) on delete restrict,

  -- Transfer legs carry a transfer and no category; other types never do.
  constraint transactions_transfer_shape check (
    (type in ('transfer_in', 'transfer_out'))
      = (transfer_id is not null)
  ),
  constraint transactions_transfer_no_category check (
    transfer_id is null or category_id is null
  ),
  -- Only income rows can be refunds.
  constraint transactions_refund_is_income check (
    refund_of_id is null or type = 'income'
  )
);

create unique index transactions_user_idempotency_uq
  on public.transactions (user_id, idempotency_key) where idempotency_key is not null;
create unique index transactions_transfer_leg_uq
  on public.transactions (transfer_id, type) where transfer_id is not null;
create index transactions_user_date_idx
  on public.transactions (user_id, occurred_on desc, created_at desc, id);
create index transactions_wallet_date_idx
  on public.transactions (wallet_id, occurred_on desc);
create index transactions_category_idx
  on public.transactions (category_id) where category_id is not null;
create index transactions_refund_of_idx
  on public.transactions (refund_of_id) where refund_of_id is not null;

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Wallet balances: derived, never cached.
-- ---------------------------------------------------------------------------
create view public.wallet_balances
with (security_invoker = true) as
select
  w.id as wallet_id,
  w.user_id,
  w.opening_balance + coalesce(sum(t.signed_amount), 0)::bigint as balance
from public.wallets w
left join public.transactions t
  on t.wallet_id = w.id and t.user_id = w.user_id
group by w.id, w.user_id, w.opening_balance;

-- ---------------------------------------------------------------------------
-- RLS and grants.
-- Wallets/categories: direct CRUD under RLS.
-- Transactions/transfers: read-only for clients; writes go through the
-- SECURITY DEFINER functions in the next migration so invariants always hold.
-- ---------------------------------------------------------------------------
alter table public.wallets enable row level security;
alter table public.categories enable row level security;
alter table public.transfers enable row level security;
alter table public.transactions enable row level security;

revoke all on public.wallets, public.categories, public.transfers, public.transactions, public.wallet_balances
  from anon, authenticated;

grant select, insert, update, delete on public.wallets to authenticated;
grant select, insert, update, delete on public.categories to authenticated;
grant select on public.transfers, public.transactions, public.wallet_balances to authenticated;

create policy wallets_select_own on public.wallets
  for select to authenticated using (user_id = (select auth.uid()));
create policy wallets_insert_own on public.wallets
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy wallets_update_own on public.wallets
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy wallets_delete_own on public.wallets
  for delete to authenticated using (user_id = (select auth.uid()));

create policy categories_select_own on public.categories
  for select to authenticated using (user_id = (select auth.uid()));
create policy categories_insert_own on public.categories
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy categories_update_own on public.categories
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy categories_delete_own on public.categories
  for delete to authenticated using (user_id = (select auth.uid()));

create policy transfers_select_own on public.transfers
  for select to authenticated using (user_id = (select auth.uid()));
create policy transactions_select_own on public.transactions
  for select to authenticated using (user_id = (select auth.uid()));
