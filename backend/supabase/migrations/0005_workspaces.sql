-- 0005_workspaces.sql
--
-- B2B multi-tenant workspaces. See docs/superpowers/specs/2026-04-16-b2b-workspaces-design.md.
--
-- Auth is mediated by Edge Functions using the service role key; no RLS
-- to keep the pattern consistent with accounts/devices/subscriptions/license_keys.

-- === workspaces =========================================================

create table public.workspaces (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  owner_email     text not null references public.accounts(email),
  plan_tier       text not null check (plan_tier in ('agency')),
  plan_status     text not null check (plan_status in ('trialing','active','past_due','canceled')),
  seat_limit      int  not null default 10 check (seat_limit > 0),
  past_due_since  timestamptz,
  created_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

create index workspaces_by_owner on public.workspaces(owner_email);
create index workspaces_not_deleted on public.workspaces(id) where deleted_at is null;

comment on table public.workspaces is
  'B2B tenant. One workspace = one agency customer. Soft-deleted via deleted_at; hard purge after 30d.';

-- === workspace_members ==================================================

create table public.workspace_members (
  workspace_id              uuid not null references public.workspaces(id) on delete cascade,
  email                     text not null references public.accounts(email),
  role                      text not null check (role in ('admin','employee','client')),
  assigned_jira_project_key  text,
  assigned_jira_project_name text,
  joined_at                 timestamptz not null default now(),
  primary key (workspace_id, email),
  -- Clients must have a project assigned; other roles don't
  constraint client_has_project
    check (role <> 'client' or assigned_jira_project_key is not null)
);

-- Enforces "users can't belong to multiple workspaces in v1"
create unique index workspace_members_one_workspace_per_email
  on public.workspace_members(email);

create index workspace_members_by_workspace on public.workspace_members(workspace_id);

comment on table public.workspace_members is
  'Membership row per (workspace, email). Role drives extension UI: '
  'admin has full access + dashboard; employee has full B2C UI; '
  'client is locked to the assigned Jira project.';

-- === workspace_integrations =============================================

create table public.workspace_integrations (
  workspace_id        uuid primary key references public.workspaces(id) on delete cascade,
  cloud_id            text not null,
  site_name           text not null,
  site_url            text not null,
  connected_by_email  text not null references public.accounts(email),
  connected_at        timestamptz not null default now()
);

comment on table public.workspace_integrations is
  'Workspace-level Jira site config. Tokens are NOT stored here — each member OAuths '
  'themselves in the extension. Only the cloudId + display fields live server-side so '
  'employees/clients can inherit the site without entering it manually.';

-- === workspace_invites ==================================================

create table public.workspace_invites (
  id                         uuid primary key default gen_random_uuid(),
  workspace_id               uuid not null references public.workspaces(id) on delete cascade,
  token                      text not null unique,
  role                       text not null check (role in ('employee','client')),
  assigned_jira_project_key  text,
  assigned_jira_project_name text,
  -- allowed/consumed emails are stored lowercased for case-insensitive matching
  allowed_emails             text[] not null check (array_length(allowed_emails, 1) > 0),
  consumed_by_email          text[] not null default '{}',
  created_by_email           text not null references public.accounts(email),
  created_at                 timestamptz not null default now(),
  revoked_at                 timestamptz,
  constraint client_invite_has_project
    check (role <> 'client' or assigned_jira_project_key is not null)
);

create index workspace_invites_by_workspace on public.workspace_invites(workspace_id);
create index workspace_invites_active
  on public.workspace_invites(workspace_id)
  where revoked_at is null;

comment on table public.workspace_invites is
  'Email-allowlisted invite link. One token serves N emails; each email may redeem once. '
  'Seat limit is checked at accept-invite time, not at generation.';
