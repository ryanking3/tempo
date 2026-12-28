-- Notes: free text, separate from tasks. Run after 0002_habits_focus_push.sql.
-- The first line of `body` is shown as the note's title.

create table public.notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null default '',
  created_at timestamptz not null default now(),
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create index notes_user_synced on public.notes (user_id, synced_at);

create trigger tempo_touch before insert or update on public.notes
  for each row execute function public.tempo_touch();

alter table public.notes enable row level security;

create policy "owner only" on public.notes for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.notes to authenticated;

alter publication supabase_realtime add table public.notes;
