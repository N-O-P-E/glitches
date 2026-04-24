-- 0012_activation_events_retention.sql
-- Keep activation_events for 30 days (audit + rate-limit). Delete older rows
-- nightly. Prevents unbounded growth under sustained auth attacks.

create extension if not exists pg_cron;

-- Schedule at 03:30 UTC (off-peak). pg_cron runs in the postgres db.
select cron.schedule(
  'activation_events_retention',
  '30 3 * * *',
  $$delete from public.activation_events where created_at < now() - interval '30 days'$$
);
