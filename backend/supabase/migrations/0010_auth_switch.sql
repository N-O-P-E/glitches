-- 0010_auth_switch.sql
-- Supports magic-link + license key auth replacing Google OAuth.
-- See docs/superpowers/specs/2026-04-23-auth-switch-design.md.

-- === license_keys widened to hold solo / workspace / lifetime keys ===
alter table public.license_keys
  add column seat_limit    int,
  add column workspace_id  uuid references public.workspaces(id) on delete cascade,
  add column owner_email   text references public.accounts(email),
  add column revoked_at    timestamptz;

create index license_keys_by_workspace on public.license_keys(workspace_id) where workspace_id is not null;
create index license_keys_by_owner     on public.license_keys(owner_email)  where owner_email is not null;
create index license_keys_active       on public.license_keys(key) where revoked_at is null;

-- === accounts gets a license_key pointer (nullable; null for workspace members) ===
alter table public.accounts
  add column license_key text references public.license_keys(key);

-- === workspace_members tracks activation timestamp ===
alter table public.workspace_members
  add column activated_at timestamptz;

-- === activation events audit + rate-limit ===
create table public.activation_events (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  key         text,
  device_id   uuid,
  success     boolean not null,
  error_code  text,
  ip_hash     text,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index activation_events_by_email_time on public.activation_events(email, created_at desc);
create index activation_events_by_ip_time    on public.activation_events(ip_hash, created_at desc);

-- RLS parity with existing tables (service-role access only; no public policy needed)
alter table public.activation_events enable row level security;

comment on table public.activation_events is
  'Audit log for license-key activation attempts; used for rate-limit bucketing and ops visibility.';
comment on column public.license_keys.seat_limit is 'null for solo/lifetime; N for workspace keys.';
comment on column public.license_keys.workspace_id is 'set for workspace keys; null otherwise.';
comment on column public.license_keys.owner_email is 'billing/owner email; set for solo, lifetime, and workspace (= admin).';
comment on column public.license_keys.revoked_at is 'non-null = key no longer usable for new activations or JWT refresh.';
comment on column public.accounts.license_key is 'set for solo/lifetime accounts (1:1); null for workspace members (they resolve via workspace_members).';
comment on column public.workspace_members.activated_at is 'set by activate function on first successful activation; null = pending.';
