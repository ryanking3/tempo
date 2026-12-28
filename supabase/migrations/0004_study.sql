-- Study mode: exams, and the link from a task to the exam it is a study session
-- for. Run after 0003_notes.sql. Both tables are new, so nothing changes for
-- accounts that never turn study mode on.

create table public.exams (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  date date not null,
  area_id uuid,
  -- [{ id, name, weight 1-3, confidence 1-5 }]
  topics jsonb not null default '[]'::jsonb,
  -- Study minutes for each weekday, Monday first.
  availability jsonb not null default '[]'::jsonb,
  session_min integer not null default 60,
  created_at timestamptz not null default now(),
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create table public.studies (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null,
  exam_id uuid not null,
  topic_id text,
  -- 0 for a planned session, 1 and up for spaced reviews.
  step integer not null default 0,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create index exams_user_synced on public.exams (user_id, synced_at);
create index studies_user_synced on public.studies (user_id, synced_at);

create trigger tempo_touch before insert or update on public.exams
  for each row execute function public.tempo_touch();
create trigger tempo_touch before insert or update on public.studies
  for each row execute function public.tempo_touch();

alter table public.exams enable row level security;
alter table public.studies enable row level security;

create policy "owner only" on public.exams for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "owner only" on public.studies for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.exams to authenticated;
grant select, insert, update, delete on public.studies to authenticated;

alter publication supabase_realtime add table public.exams;
alter publication supabase_realtime add table public.studies;
