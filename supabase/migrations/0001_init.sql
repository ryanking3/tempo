-- Tempo schema. Run once in the Supabase SQL editor (or `supabase db push`).
--
-- Sync model: clients write rows with their own `updated_at` (last write wins).
-- The server stamps `synced_at` on every write; clients pull by `synced_at` so
-- device clock skew cannot hide a row. Deletes are soft (`deleted = true`).

create or replace function public.tempo_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Ignore a write that is older than what is stored.
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := now();
  return new;
end
$$;

create table public.areas (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text not null,
  sort double precision not null default 0,
  archived boolean not null default false,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area_id uuid not null,
  name text not null,
  sort double precision not null default 0,
  archived boolean not null default false,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  notes text not null default '',
  area_id uuid,
  project_id uuid,
  parent_id uuid,
  done boolean not null default false,
  done_at timestamptz,
  due_date date,
  scheduled_date date,
  priority smallint not null default 0,
  estimate_min integer,
  jira_key text,
  jira_url text,
  recurrence text check (recurrence in ('daily', 'weekdays', 'weekly', 'monthly')),
  sort double precision not null default 0,
  created_at timestamptz not null default now(),
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create table public.blocks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  start_min integer not null check (start_min between 0 and 1439),
  duration_min integer not null check (duration_min > 0),
  task_id uuid,
  label text not null default '',
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['areas', 'projects', 'tasks', 'blocks'] loop
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_user_synced', t);
    execute format(
      'create trigger tempo_touch before insert or update on public.%I
         for each row execute function public.tempo_touch()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "owner only" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    -- Signed-in users only; there is no access for the anonymous role.
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end
$$;
