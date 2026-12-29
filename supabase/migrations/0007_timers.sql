-- When a running timer ends, so the send-reminders function can push
-- "time's up" to the owner's devices if the page that started it is closed or
-- asleep by then. A page that rings by itself deletes its row first. Not part
-- of the sync engine: the client writes it directly, like push_subscriptions.
create table public.timers (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ends_at timestamptz not null,
  -- The notification's words, worked out by the app that started the timer.
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);

create index timers_ends_at on public.timers (ends_at);

alter table public.timers enable row level security;

create policy "owner only" on public.timers for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.timers to authenticated;
-- The sender reads with the service role (see 0006).
grant select, delete on public.timers to service_role;
