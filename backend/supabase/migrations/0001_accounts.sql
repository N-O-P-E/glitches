-- 0001_accounts.sql
create table public.accounts (
  email         text primary key,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

comment on table public.accounts is 'One row per Google-authenticated user of the extension.';
