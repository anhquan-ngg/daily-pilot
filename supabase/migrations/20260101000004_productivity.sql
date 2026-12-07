-- Productivity MVP: projects, tasks, calendar events, time entries.
-- Timers persist their start timestamp; elapsed time is always derived from
-- timestamps, never from a browser counter.

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create unique index projects_user_name_active_uq
  on public.projects (user_id, lower(btrim(name))) where archived_at is null;
create index projects_user_idx on public.projects (user_id);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'completed', 'cancelled')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'urgent')),
  -- Calendar date in the user's timezone; no time component.
  due_on date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete restrict,
  constraint tasks_completed_at_matches_status check (
    (status = 'completed') = (completed_at is not null)
  )
);

create index tasks_user_status_due_idx on public.tasks (user_id, status, due_on);
create index tasks_user_created_idx on public.tasks (user_id, created_at desc);
create index tasks_project_idx on public.tasks (project_id) where project_id is not null;

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- Keeps completed_at consistent with status regardless of the caller.
create or replace function public.tasks_sync_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'completed' then
    new.completed_at = coalesce(new.completed_at, now());
  else
    new.completed_at = null;
  end if;
  return new;
end;
$$;

create trigger tasks_sync_completed_at
  before insert or update of status on public.tasks
  for each row execute function public.tasks_sync_completed_at();

-- ---------------------------------------------------------------------------
-- Calendar events. Timed events use timestamptz; all-day events use dates so
-- they never shift across timezones.
-- ---------------------------------------------------------------------------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  all_day boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  start_date date,
  end_date date,
  category text not null default 'general'
    check (category in ('general', 'work', 'personal', 'health', 'study', 'finance', 'time_block')),
  task_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id),
  constraint calendar_events_shape check (
    (all_day
      and start_date is not null and end_date is not null and end_date >= start_date
      and starts_at is null and ends_at is null)
    or
    (not all_day
      and starts_at is not null and ends_at is not null and ends_at > starts_at
      and start_date is null and end_date is null)
  )
);

create index calendar_events_user_timed_idx
  on public.calendar_events (user_id, starts_at) where not all_day;
create index calendar_events_user_allday_idx
  on public.calendar_events (user_id, start_date) where all_day;
create index calendar_events_task_idx
  on public.calendar_events (task_id) where task_id is not null;

create trigger calendar_events_set_updated_at
  before update on public.calendar_events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Time entries. ended_at IS NULL means the timer is running.
-- ---------------------------------------------------------------------------
create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  task_id uuid,
  project_id uuid,
  category text not null default 'work'
    check (category in ('work', 'study', 'personal_development', 'exercise', 'entertainment', 'rest', 'other')),
  description text check (description is null or char_length(description) <= 500),
  started_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  constraint time_entries_range check (ended_at is null or ended_at > started_at)
);

-- At most one running timer per user.
create unique index time_entries_one_running_uq
  on public.time_entries (user_id) where ended_at is null;
create index time_entries_user_started_idx on public.time_entries (user_id, started_at desc);
create index time_entries_task_idx on public.time_entries (task_id) where task_id is not null;
create index time_entries_project_idx on public.time_entries (project_id) where project_id is not null;

create trigger time_entries_set_updated_at
  before update on public.time_entries
  for each row execute function public.set_updated_at();

-- Timers: server clock (now()) is the only time source for start and stop.
create or replace function public.start_time_entry(
  p_category text default 'work',
  p_task_id uuid default null,
  p_project_id uuid default null,
  p_description text default null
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
  if p_task_id is not null and not exists (
    select 1 from public.tasks t where t.id = p_task_id and t.user_id = v_uid
  ) then
    raise exception 'Task not found' using errcode = 'P0002';
  end if;
  if p_project_id is not null and not exists (
    select 1 from public.projects p where p.id = p_project_id and p.user_id = v_uid
  ) then
    raise exception 'Project not found' using errcode = 'P0002';
  end if;

  -- Unique partial index raises 23505 if a timer is already running.
  insert into public.time_entries (user_id, task_id, project_id, category, description, started_at)
  values (v_uid, p_task_id, p_project_id, p_category, nullif(btrim(p_description), ''), now())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.stop_time_entry()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.current_user_id_or_raise();
  v_id uuid;
begin
  -- A sub-millisecond start/stop would violate ended_at > started_at; clamp by 1 ms.
  update public.time_entries e
  set ended_at = greatest(now(), e.started_at + interval '1 millisecond')
  where e.user_id = v_uid and e.ended_at is null
  returning e.id into v_id;

  if v_id is null then
    raise exception 'No running timer' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

revoke all on function
  public.start_time_entry(text, uuid, uuid, text),
  public.stop_time_entry()
from public, anon;
grant execute on function
  public.start_time_entry(text, uuid, uuid, text),
  public.stop_time_entry()
to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: direct CRUD under ownership policies. Time entries cannot be inserted
-- with a null ended_at directly (running timers go through start_time_entry).
-- ---------------------------------------------------------------------------
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.calendar_events enable row level security;
alter table public.time_entries enable row level security;

revoke all on public.projects, public.tasks, public.calendar_events, public.time_entries
  from anon, authenticated;
grant select, insert, update, delete on public.projects, public.tasks, public.calendar_events
  to authenticated;
grant select, insert, update, delete on public.time_entries to authenticated;

create policy projects_select_own on public.projects
  for select to authenticated using (user_id = (select auth.uid()));
create policy projects_insert_own on public.projects
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy projects_update_own on public.projects
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy projects_delete_own on public.projects
  for delete to authenticated using (user_id = (select auth.uid()));

create policy tasks_select_own on public.tasks
  for select to authenticated using (user_id = (select auth.uid()));
create policy tasks_insert_own on public.tasks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy tasks_update_own on public.tasks
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy tasks_delete_own on public.tasks
  for delete to authenticated using (user_id = (select auth.uid()));

create policy calendar_events_select_own on public.calendar_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy calendar_events_insert_own on public.calendar_events
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy calendar_events_update_own on public.calendar_events
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy calendar_events_delete_own on public.calendar_events
  for delete to authenticated using (user_id = (select auth.uid()));

create policy time_entries_select_own on public.time_entries
  for select to authenticated using (user_id = (select auth.uid()));
-- Manual entries only: must be finished. Running timers use start_time_entry.
create policy time_entries_insert_manual_own on public.time_entries
  for insert to authenticated
  with check (user_id = (select auth.uid()) and ended_at is not null);
create policy time_entries_update_own on public.time_entries
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy time_entries_delete_own on public.time_entries
  for delete to authenticated using (user_id = (select auth.uid()));
