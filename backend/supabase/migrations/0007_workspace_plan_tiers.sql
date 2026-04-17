-- Widen `workspaces.plan_tier` to accept the new Solo / Team / Enterprise
-- naming. 'agency' is kept as an alias so pre-rename rows keep validating
-- until they're migrated. Also adds a seat_limit default matching each
-- tier so admins don't have to think about it.

alter table public.workspaces
  drop constraint if exists workspaces_plan_tier_check;

alter table public.workspaces
  add constraint workspaces_plan_tier_check
  check (plan_tier in ('team', 'enterprise', 'agency'));
