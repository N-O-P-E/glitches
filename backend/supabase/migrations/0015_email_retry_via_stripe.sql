-- 0015_email_retry_via_stripe.sql
-- Replaces the email_outbox + pg_cron poller (0014) with Stripe-native retry.
--
-- For Glitches' actual volume (a few signups/month, and an email-send failure
-- that has happened once ever), a 5-minute poller to catch a near-never event
-- was the wrong shape. Instead, stripe-webhook now returns a non-2xx when an
-- activation email fails to send, and Stripe's own retry engine redelivers the
-- event (exponential backoff, up to ~3 days, then surfaced as a failed webhook
-- in the Stripe dashboard with optional alerts). Zero standing infrastructure.
--
-- A new license_keys.activation_email_sent_at stamp makes the webhook
-- idempotent: a Stripe redelivery re-attempts a failed send but never
-- duplicates a successful one.

-- 1. Stop the 5-minute poller scheduled in 0014.
do $$
begin
  perform cron.unschedule('process_email_outbox');
exception
  when others then null; -- already gone
end $$;

-- 2. Drop the outbox dead-letter table — Stripe is the retry queue now.
drop table if exists public.email_outbox;

-- 3. Idempotency stamp: set by stripe-webhook once the activation email for a
--    key sends successfully.
alter table public.license_keys
  add column if not exists activation_email_sent_at timestamptz;

comment on column public.license_keys.activation_email_sent_at is
  'Set by stripe-webhook after the activation email for this key sends successfully. Guards against duplicate welcome emails when Stripe redelivers an event.';

-- Note: the pg_net extension enabled in 0014 is left in place — it is harmless
-- and may be reused. The process-email-outbox Edge Function is removed
-- separately via `supabase functions delete process-email-outbox`.
