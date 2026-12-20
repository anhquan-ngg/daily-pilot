create table finance_private.finance_job_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  owners_processed integer not null default 0,
  owners_deferred integer not null default 0,
  owners_failed integer not null default 0,
  error_codes text[] not null default '{}'
);
alter table finance_private.finance_job_runs enable row level security;
revoke all on finance_private.finance_job_runs from public, anon, authenticated, service_role;

create table finance_private.finance_job_cursor (
  singleton boolean primary key default true check (singleton),
  last_owner uuid
);
alter table finance_private.finance_job_cursor enable row level security;
revoke all on finance_private.finance_job_cursor from public, anon, authenticated, service_role;
insert into finance_private.finance_job_cursor default values;

-- Owners whose last run failed. They are retried at the start of the next run, ahead of the cursor sweep.
create table finance_private.finance_job_retries (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  failed_at timestamptz not null default clock_timestamp()
);
alter table finance_private.finance_job_retries enable row level security;
revoke all on finance_private.finance_job_retries from public, anon, authenticated, service_role;

create function finance_private.run_finance_catch_up() returns void
language plpgsql set search_path = '' as $$
declare
  v_run bigint;
  v_after uuid;
  v_owner uuid;
  v_last uuid;
  v_retry boolean;
  v_windowed boolean;
  v_processed integer := 0;
  v_deferred integer := 0;
  v_failed integer := 0;
  v_codes text[] := '{}';
begin
  select last_owner into v_after from finance_private.finance_job_cursor where singleton for update skip locked;
  if not found then return; end if;
  insert into finance_private.finance_job_runs default values returning id into v_run;
  for v_owner, v_retry, v_windowed in
    select c.user_id, bool_or(c.retry), bool_or(not c.retry) from (
      select r.user_id, true as retry from (
        select f.user_id from finance_private.finance_job_retries f order by f.failed_at, f.user_id limit 20
      ) r
      union all
      select w.user_id, false from (
        select u.user_id from (
          select t.user_id from public.interest_terms t
          union select a.user_id from public.debt_accounts a
        ) u where v_after is null or u.user_id > v_after order by u.user_id limit 20
      ) w
    ) c group by c.user_id order by bool_or(c.retry) desc, c.user_id
  loop
    if v_windowed and (v_last is null or v_owner > v_last) then v_last := v_owner; end if;
    begin
      if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('finance:' || v_owner::text,0)) then
        v_deferred := v_deferred + 1;
        continue;
      end if;
      perform finance_private.catch_up(v_owner);
      perform finance_private.catch_up_debts(v_owner);
      delete from finance_private.finance_job_retries f where f.user_id = v_owner;
      v_processed := v_processed + 1;
    exception when others then
      insert into finance_private.finance_job_retries (user_id) values (v_owner) on conflict (user_id) do nothing;
      v_failed := v_failed + 1;
      if not sqlstate = any(v_codes) then v_codes := array_append(v_codes,sqlstate); end if;
    end;
  end loop;
  update finance_private.finance_job_cursor set last_owner = v_last where singleton;
  update finance_private.finance_job_runs set finished_at = clock_timestamp(), owners_processed = v_processed,
    owners_deferred = v_deferred, owners_failed = v_failed, error_codes = v_codes where id = v_run;
  delete from finance_private.finance_job_runs where started_at < now() - interval '30 days';
end;
$$;
revoke all on function finance_private.run_finance_catch_up() from public, anon, authenticated, service_role;

-- PGlite applies the core migrations without the optional scheduler extension.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('dailypilot-finance-catch-up', '5 * * * *',
      'select finance_private.run_finance_catch_up()');
  end if;
end;
$$;
