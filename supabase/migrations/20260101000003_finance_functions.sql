-- Atomic, idempotent finance mutations.
-- Clients cannot write transactions/transfers directly (no INSERT/UPDATE/DELETE
-- grants); they call these SECURITY DEFINER functions, which derive the owner
-- from auth.uid() and enforce every ledger invariant inside one transaction.
--
-- Security review notes (applies to every function below):
--   * set search_path = '' and fully-qualified names (no search_path hijack)
--   * EXECUTE revoked from PUBLIC/anon, granted to authenticated only
--   * owner is never taken from input; auth.uid() is the only identity source
--   * every referenced row is re-checked against that owner

create or replace function public.current_user_id_or_raise()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.current_user_id_or_raise() from public, anon;
grant execute on function public.current_user_id_or_raise() to authenticated;

-- Validates wallet usability for new ledger entries.
create or replace function public.assert_wallet_writable(p_user_id uuid, p_wallet_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_archived timestamptz;
begin
  select w.archived_at into v_archived
  from public.wallets w
  where w.id = p_wallet_id and w.user_id = p_user_id
  for share;

  if not found then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;
  if v_archived is not null then
    raise exception 'Wallet is archived' using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.assert_wallet_writable(uuid, uuid) from public, anon, authenticated;

-- Validates that a category belongs to the user and matches the entry kind.
create or replace function public.assert_category_matches(
  p_user_id uuid, p_category_id uuid, p_type text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
  v_archived timestamptz;
begin
  if p_category_id is null then
    return;
  end if;
  select c.kind, c.archived_at into v_kind, v_archived
  from public.categories c
  where c.id = p_category_id and c.user_id = p_user_id;

  if not found then
    raise exception 'Category not found' using errcode = 'P0002';
  end if;
  if v_kind <> p_type then
    raise exception 'Category kind does not match transaction type' using errcode = '23514';
  end if;
  if v_archived is not null then
    raise exception 'Category is archived' using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.assert_category_matches(uuid, uuid, text) from public, anon, authenticated;

-- Refund rules: must reference an expense of the same user and the sum of all
-- refunds may never exceed the original amount. The original row is locked so
-- concurrent refunds serialize.
create or replace function public.assert_refund_valid(
  p_user_id uuid, p_refund_of_id uuid, p_new_amount bigint, p_excluding_id uuid
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_type text;
  v_amount bigint;
  v_refunded bigint;
begin
  select t.type, t.amount into v_type, v_amount
  from public.transactions t
  where t.id = p_refund_of_id and t.user_id = p_user_id
  for update;

  if not found then
    raise exception 'Original transaction not found' using errcode = 'P0002';
  end if;
  if v_type <> 'expense' then
    raise exception 'Only expenses can be refunded' using errcode = '23514';
  end if;

  select coalesce(sum(r.amount), 0) into v_refunded
  from public.transactions r
  where r.refund_of_id = p_refund_of_id
    and r.user_id = p_user_id
    and r.id is distinct from p_excluding_id;

  if v_refunded + p_new_amount > v_amount then
    raise exception 'Refund exceeds the original expense' using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.assert_refund_valid(uuid, uuid, bigint, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- create_transaction: income or expense (transfers use create_transfer).
-- Idempotent on (user, idempotency_key): a replay returns the original id.
-- ---------------------------------------------------------------------------
create or replace function public.create_transaction(
  p_wallet_id uuid,
  p_type text,
  p_amount bigint,
  p_occurred_on date,
  p_category_id uuid default null,
  p_description text default null,
  p_note text default null,
  p_refund_of_id uuid default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
  v_id uuid;
begin
  if p_type not in ('income', 'expense') then
    raise exception 'Type must be income or expense' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive' using errcode = '23514';
  end if;
  if p_occurred_on is null then
    raise exception 'Date is required' using errcode = '23502';
  end if;

  if p_idempotency_key is not null then
    -- Serialize replays of the same key for this user.
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_idempotency_key, 0));
    select t.id into v_id
    from public.transactions t
    where t.user_id = v_uid and t.idempotency_key = p_idempotency_key;
    if found then
      return v_id;
    end if;
  end if;

  perform public.assert_wallet_writable(v_uid, p_wallet_id);
  perform public.assert_category_matches(v_uid, p_category_id, p_type);

  if p_refund_of_id is not null then
    if p_type <> 'income' then
      raise exception 'Only income can be a refund' using errcode = '23514';
    end if;
    perform public.assert_refund_valid(v_uid, p_refund_of_id, p_amount, null);
  end if;

  insert into public.transactions (
    user_id, wallet_id, type, amount, occurred_on, category_id,
    description, note, refund_of_id, idempotency_key
  )
  values (
    v_uid, p_wallet_id, p_type, p_amount, p_occurred_on, p_category_id,
    nullif(btrim(p_description), ''), nullif(btrim(p_note), ''), p_refund_of_id, p_idempotency_key
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- update_transaction: income/expense only. Type and refund link are immutable.
-- ---------------------------------------------------------------------------
create or replace function public.update_transaction(
  p_id uuid,
  p_wallet_id uuid,
  p_amount bigint,
  p_occurred_on date,
  p_category_id uuid default null,
  p_description text default null,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
  v_row public.transactions%rowtype;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive' using errcode = '23514';
  end if;

  select * into v_row
  from public.transactions t
  where t.id = p_id and t.user_id = v_uid
  for update;

  if not found then
    raise exception 'Transaction not found' using errcode = 'P0002';
  end if;
  if v_row.transfer_id is not null then
    raise exception 'Transfers must be edited through update_transfer' using errcode = '23514';
  end if;

  if p_wallet_id <> v_row.wallet_id then
    perform public.assert_wallet_writable(v_uid, p_wallet_id);
  end if;
  if p_category_id is distinct from v_row.category_id then
    perform public.assert_category_matches(v_uid, p_category_id, v_row.type);
  end if;

  if v_row.refund_of_id is not null then
    perform public.assert_refund_valid(v_uid, v_row.refund_of_id, p_amount, p_id);
  elsif v_row.type = 'expense' then
    -- Cannot shrink an expense below what has already been refunded.
    perform 1 from public.transactions r
    where r.refund_of_id = p_id and r.user_id = v_uid;
    if found and p_amount < (
      select coalesce(sum(r.amount), 0)
      from public.transactions r
      where r.refund_of_id = p_id and r.user_id = v_uid
    ) then
      raise exception 'Amount is lower than the refunds already recorded' using errcode = '23514';
    end if;
  end if;

  update public.transactions
  set wallet_id = p_wallet_id,
      amount = p_amount,
      occurred_on = p_occurred_on,
      category_id = p_category_id,
      description = nullif(btrim(p_description), ''),
      note = nullif(btrim(p_note), '')
  where id = p_id and user_id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- delete_transaction: hard delete. Balances are derived, so removing a ledger
-- row is the reversal. Expenses with refunds and transfer legs are rejected
-- (use delete_transfer / delete the refunds first).
-- ---------------------------------------------------------------------------
create or replace function public.delete_transaction(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
  v_transfer uuid;
begin
  select t.transfer_id into v_transfer
  from public.transactions t
  where t.id = p_id and t.user_id = v_uid
  for update;

  if not found then
    raise exception 'Transaction not found' using errcode = 'P0002';
  end if;
  if v_transfer is not null then
    raise exception 'Transfers must be deleted through delete_transfer' using errcode = '23514';
  end if;

  -- FK refund_of_id ON DELETE RESTRICT raises 23503 if refunds exist.
  delete from public.transactions where id = p_id and user_id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Transfers: header + two ledger legs in one atomic statement group.
-- ---------------------------------------------------------------------------
create or replace function public.write_transfer_legs(
  p_transfer_id uuid,
  p_user_id uuid,
  p_from_wallet_id uuid,
  p_to_wallet_id uuid,
  p_amount bigint,
  p_occurred_on date,
  p_note text
)
returns void
language sql
set search_path = ''
as $$
  insert into public.transactions (user_id, wallet_id, type, amount, occurred_on, note, transfer_id)
  values
    (p_user_id, p_from_wallet_id, 'transfer_out', p_amount, p_occurred_on, p_note, p_transfer_id),
    (p_user_id, p_to_wallet_id,   'transfer_in',  p_amount, p_occurred_on, p_note, p_transfer_id);
$$;

revoke all on function public.write_transfer_legs(uuid, uuid, uuid, uuid, bigint, date, text)
  from public, anon, authenticated;

create or replace function public.create_transfer(
  p_from_wallet_id uuid,
  p_to_wallet_id uuid,
  p_amount bigint,
  p_occurred_on date,
  p_note text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
  v_id uuid;
  v_from_currency text;
  v_to_currency text;
  v_note text := nullif(btrim(p_note), '');
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive' using errcode = '23514';
  end if;
  if p_occurred_on is null then
    raise exception 'Date is required' using errcode = '23502';
  end if;
  if p_from_wallet_id = p_to_wallet_id then
    raise exception 'Source and destination wallets must differ' using errcode = '23514';
  end if;

  if p_idempotency_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':' || p_idempotency_key, 0));
    select t.id into v_id
    from public.transfers t
    where t.user_id = v_uid and t.idempotency_key = p_idempotency_key;
    if found then
      return v_id;
    end if;
  end if;

  perform public.assert_wallet_writable(v_uid, p_from_wallet_id);
  perform public.assert_wallet_writable(v_uid, p_to_wallet_id);

  select w.currency into v_from_currency from public.wallets w
    where w.id = p_from_wallet_id and w.user_id = v_uid;
  select w.currency into v_to_currency from public.wallets w
    where w.id = p_to_wallet_id and w.user_id = v_uid;
  if v_from_currency <> v_to_currency then
    raise exception 'Cross-currency transfers are not supported' using errcode = '23514';
  end if;

  insert into public.transfers (
    user_id, from_wallet_id, to_wallet_id, amount, occurred_on, note, idempotency_key
  )
  values (
    v_uid, p_from_wallet_id, p_to_wallet_id, p_amount, p_occurred_on, v_note, p_idempotency_key
  )
  returning id into v_id;

  perform public.write_transfer_legs(
    v_id, v_uid, p_from_wallet_id, p_to_wallet_id, p_amount, p_occurred_on, v_note
  );
  return v_id;
end;
$$;

create or replace function public.update_transfer(
  p_id uuid,
  p_from_wallet_id uuid,
  p_to_wallet_id uuid,
  p_amount bigint,
  p_occurred_on date,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
  v_existing public.transfers%rowtype;
  v_from_currency text;
  v_to_currency text;
  v_note text := nullif(btrim(p_note), '');
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive' using errcode = '23514';
  end if;
  if p_from_wallet_id = p_to_wallet_id then
    raise exception 'Source and destination wallets must differ' using errcode = '23514';
  end if;

  select * into v_existing from public.transfers t
  where t.id = p_id and t.user_id = v_uid
  for update;
  if not found then
    raise exception 'Transfer not found' using errcode = 'P0002';
  end if;

  if p_from_wallet_id <> v_existing.from_wallet_id then
    perform public.assert_wallet_writable(v_uid, p_from_wallet_id);
  end if;
  if p_to_wallet_id <> v_existing.to_wallet_id then
    perform public.assert_wallet_writable(v_uid, p_to_wallet_id);
  end if;

  select w.currency into v_from_currency from public.wallets w
    where w.id = p_from_wallet_id and w.user_id = v_uid;
  select w.currency into v_to_currency from public.wallets w
    where w.id = p_to_wallet_id and w.user_id = v_uid;
  if v_from_currency is null or v_to_currency is null then
    raise exception 'Wallet not found' using errcode = 'P0002';
  end if;
  if v_from_currency <> v_to_currency then
    raise exception 'Cross-currency transfers are not supported' using errcode = '23514';
  end if;

  update public.transfers
  set from_wallet_id = p_from_wallet_id,
      to_wallet_id = p_to_wallet_id,
      amount = p_amount,
      occurred_on = p_occurred_on,
      note = v_note
  where id = p_id and user_id = v_uid;

  update public.transactions
  set wallet_id = case type when 'transfer_out' then p_from_wallet_id else p_to_wallet_id end,
      amount = p_amount,
      occurred_on = p_occurred_on,
      note = v_note
  where transfer_id = p_id and user_id = v_uid;
end;
$$;

create or replace function public.delete_transfer(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
begin
  -- Ledger legs are removed by ON DELETE CASCADE in the same statement.
  delete from public.transfers where id = p_id and user_id = v_uid;
  if not found then
    raise exception 'Transfer not found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.create_transaction(uuid, text, bigint, date, uuid, text, text, uuid, text),
  public.update_transaction(uuid, uuid, bigint, date, uuid, text, text),
  public.delete_transaction(uuid),
  public.create_transfer(uuid, uuid, bigint, date, text, text),
  public.update_transfer(uuid, uuid, uuid, bigint, date, text),
  public.delete_transfer(uuid)
from public, anon;

grant execute on function
  public.create_transaction(uuid, text, bigint, date, uuid, text, text, uuid, text),
  public.update_transaction(uuid, uuid, bigint, date, uuid, text, text),
  public.delete_transaction(uuid),
  public.create_transfer(uuid, uuid, bigint, date, text, text),
  public.update_transfer(uuid, uuid, uuid, bigint, date, text),
  public.delete_transfer(uuid)
to authenticated;
