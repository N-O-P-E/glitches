-- 0004_license_keys.sql
create table public.license_keys (
  key             text primary key,
  type            text not null default 'lifetime',    -- future: 'months:N'
  created_at      timestamptz not null default now(),
  redeemed_at     timestamptz,
  redeemed_email  text references public.accounts(email) on delete set null,
  note            text                                   -- internal, who this was for
);

create index license_keys_unredeemed on public.license_keys(key) where redeemed_at is null;
