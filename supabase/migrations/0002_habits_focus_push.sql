-- Routines, habits, focus time and push subscriptions. Run after 0001_init.sql.

alter table public.tasks add column spent_min integer not null default 0;

create table public.routines (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  sort double precision not null default 0,
  archived boolean not null default false,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

-- A habit with a routine_id is one step of that routine.
create table public.habits (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  routine_id uuid,
  target_per_week smallint not null default 7 check (target_per_week between 1 and 7),
  sort double precision not null default 0,
  archived boolean not null default false,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

-- One habit ticked on one day. Two devices may each insert a row for the same
-- day; clients count distinct dates.
create table public.checks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  date date not null,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['routines', 'habits', 'checks'] loop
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

-- One row per device that asked for push reminders. Not part of the sync
-- engine: the client upserts it directly and the send-reminders function reads it.
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  -- IANA time zone of the device; block times are local wall-clock minutes.
  tz text not null,
  lead_min integer not null default 5,
  morning_min integer not null default 480,
  evening_min integer not null default 1080,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "owner only" on public.push_subscriptions for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.push_subscriptions to authenticated;
