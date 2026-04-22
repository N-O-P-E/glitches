-- 0008_enable_rls.sql
--
-- Enable Row-Level Security on every public table. Access is already mediated
-- exclusively via Edge Functions that authenticate with the service_role key
-- (see backend/supabase/functions/_shared/supabase.ts) which bypasses RLS.
-- With RLS enabled and no policies, anon/authenticated callers hitting the
-- PostgREST API directly (using the public anon key shipped in the extension)
-- can no longer read or write these tables.
--
-- Before this migration Supabase Security Advisor flagged every table as
-- "publicly accessible" — notably `workspace_invites` exposed invite tokens
-- and allowlisted email arrays to anyone with the project URL.
--
-- The earlier comment in 0005_workspaces.sql ("no RLS to keep the pattern
-- consistent") was the wrong conclusion: consistency should have been
-- "service-role-only" — RLS off just widens the attack surface.

alter table public.accounts                enable row level security;
alter table public.devices                 enable row level security;
alter table public.subscriptions           enable row level security;
alter table public.license_keys            enable row level security;
alter table public.workspaces              enable row level security;
alter table public.workspace_members       enable row level security;
alter table public.workspace_integrations  enable row level security;
alter table public.workspace_invites       enable row level security;
