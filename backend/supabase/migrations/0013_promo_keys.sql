-- 0013_promo_keys.sql
-- Adds support for hand-issued "promo" license keys generated from the
-- /admin panel. These differ from Stripe-purchased keys in two ways:
--
--   1. They're free-floating at creation time (owner_email NULL) — the
--      first authenticated email that calls redeem-key claims them.
--   2. They can carry a per-key duration. `duration_days` is captured at
--      generation; on successful claim, redeem-key computes
--      `access_expires_at = now() + duration_days * interval '1 day'`.
--      A NULL duration means "no expiry" (effectively a lifetime promo).
--
-- A separate `claim_by` column lets the issuer cap how long the key can sit
-- unredeemed — useful for time-boxed campaigns. NULL means "no claim
-- deadline." `claim_by` and `access_expires_at` are independent: a key can
-- have both, either, or neither.
--
-- `issued_by` records which admin email generated the key, for audit.
-- It's nullable because pre-existing keys (Stripe + admin-grant-lifetime)
-- have no admin author.

alter table public.license_keys
  add column duration_days       int,
  add column claim_by            timestamptz,
  add column access_expires_at   timestamptz,
  add column issued_by           text;

-- Widen the type CHECK to include 'promo'. Drop and re-add since Postgres
-- has no ALTER CONSTRAINT modify-in-place.
alter table public.license_keys
  drop constraint license_keys_type_check;

alter table public.license_keys
  add constraint license_keys_type_check
  check (type in ('solo', 'workspace', 'lifetime', 'promo'));

-- Sanity guard: duration_days must be positive when set.
alter table public.license_keys
  add constraint license_keys_duration_days_positive
  check (duration_days is null or duration_days > 0);

comment on column public.license_keys.duration_days is
  'Days of access granted from the moment the key is redeemed. NULL = no expiry.';
comment on column public.license_keys.claim_by is
  'Hard deadline by which the key must be redeemed. NULL = no claim deadline. Independent of access_expires_at.';
comment on column public.license_keys.access_expires_at is
  'Set by redeem-key on successful claim when duration_days is non-NULL: now() + duration_days. NULL = access does not expire.';
comment on column public.license_keys.issued_by is
  'Email of the admin who generated this key via /admin. NULL for Stripe-purchased and legacy keys.';
