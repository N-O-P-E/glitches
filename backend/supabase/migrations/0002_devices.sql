-- 0002_devices.sql
create table public.devices (
  id              uuid primary key,              -- comes from the extension
  account_email   text not null references public.accounts(email) on delete cascade,
  label           text,                          -- e.g. "Chrome on Mac"
  first_seen_at   timestamptz not null default now(),
  last_seen_at    timestamptz not null default now()
);

create index devices_by_account on public.devices(account_email);

comment on table public.devices is 'One row per extension install per account. Cap enforced at 3.';
