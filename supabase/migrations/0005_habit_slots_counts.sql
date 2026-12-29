-- Habits on the timeline, and habits with a daily number. Run after 0004_study.sql.
-- All four columns are optional, so existing rows and older app versions are unaffected.

-- How long a habit takes, used when it is put on the timeline.
alter table public.habits add column duration_min integer check (duration_min > 0);
-- A number to reach each day; null for a plain tick.
alter table public.habits add column target_count integer check (target_count > 0);
-- How far a habit with a daily number got on that day.
alter table public.checks add column count integer check (count > 0);
-- Set when a block is a habit given a time on that day.
alter table public.blocks add column habit_id uuid;
