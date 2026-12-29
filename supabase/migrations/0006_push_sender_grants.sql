-- The send-reminders function reads with the service role. This project does
-- not grant table access by default, so the role needs it spelled out.
-- Safe to run more than once.
grant select, delete on public.push_subscriptions to service_role;
grant select on public.blocks, public.tasks, public.habits to service_role;
