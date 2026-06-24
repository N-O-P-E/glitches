-- 0014_email_outbox.sql
-- Durable outbox / dead-letter for transactional activation emails.
--
-- Before this, every activation-email send was best-effort: stripe-webhook,
-- admin-grant-lifetime and workspace-add-members wrapped sendActivationEmail
-- in `try { ... } catch (e) { console.error(...) }` and moved on. If Resend
-- failed (transient 5xx, rate limit, unverified from-domain, missing API
-- key), the license key was already minted but the customer never received
-- it — and nothing retried. The only trace was a log line. This is exactly
-- how colin@lutiq.com ended up with a valid, never-redeemed key.
--
-- Now: a failed send is parked here instead of being dropped, and the
-- process-email-outbox Edge Function (invoked every 5 min by pg_cron below)
-- re-sends pending rows with exponential backoff until they succeed or
-- exhaust their attempts. A row that lands in status='failed' is a real
-- ops signal: a send that needs a human.

create table public.email_outbox (
  id              uuid primary key default gen_random_uuid(),
  to_email        text not null,
  -- The GL-… license key the activation email carries. Nullable only so the
  -- table can grow to other email kinds later; activation rows always set it.
  license_key     text,
  -- Serialized EmailContext ({ type: 'solo' | 'lifetime' | ... }) so the
  -- processor can rebuild the exact email via buildActivationEmail.
  context         jsonb not null,
  status          text not null default 'pending'
                    check (status in ('pending', 'sent', 'failed')),
  attempts        int  not null default 0,
  max_attempts    int  not null default 6,
  last_error      text,
  created_at      timestamptz not null default now(),
  next_attempt_at timestamptz not null default now(),
  sent_at         timestamptz
);

-- The processor's hot query: pending rows whose backoff has elapsed, oldest
-- first. Partial index keeps it tiny once rows settle to sent/failed.
create index email_outbox_due
  on public.email_outbox (next_attempt_at)
  where status = 'pending';

-- RLS parity with every other table (0008): service-role access only, no
-- public policy. The Edge Functions use the service_role key, which bypasses
-- RLS; anon/authenticated callers hitting PostgREST directly get nothing.
alter table public.email_outbox enable row level security;

comment on table public.email_outbox is
  'Durable retry queue / dead-letter for transactional activation emails. Rows are enqueued by sendActivationEmailOrQueue when a Resend send throws, and drained by the process-email-outbox function on a 5-minute pg_cron schedule.';
comment on column public.email_outbox.status is
  'pending = awaiting (re)send; sent = delivered to Resend; failed = max_attempts exhausted, needs a human.';
comment on column public.email_outbox.next_attempt_at is
  'Earliest time the processor may retry this row. Pushed out with exponential backoff on each failure.';

-- pg_net lets pg_cron make an outbound HTTP call to the Edge Function.
-- (pg_cron itself was enabled in 0012 for activation_events retention.)
create extension if not exists pg_net;

-- Invoke process-email-outbox every 5 minutes to drain due rows.
--
-- No auth secret is passed: the function is intentionally safe to call by
-- anyone (verify_jwt = false). It only re-sends emails that are already
-- queued (i.e. keys already minted for their rightful owner_email), is gated
-- by next_attempt_at so repeated calls within a window are no-ops, and
-- returns only counts — never any PII. So there is nothing to protect with a
-- secret, and nothing secret to leak into this committed migration.
do $$
begin
  perform cron.unschedule('process_email_outbox');
exception
  when others then null; -- job didn't exist yet
end $$;

select cron.schedule(
  'process_email_outbox',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url     := 'https://hbieoplhrwygajqripla.supabase.co/functions/v1/process-email-outbox',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body    := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
  $job$
);
