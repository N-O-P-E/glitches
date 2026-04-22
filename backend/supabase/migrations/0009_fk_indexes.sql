-- 0009_fk_indexes.sql
--
-- Add covering indexes for the three foreign keys that reference
-- `public.accounts(email)` but have no index on the child column. Without
-- these, deletes or updates on `accounts` force a sequential scan of the
-- entire child table to enforce the FK. Cheap to add; low priority today
-- (tables are small) but avoids a foot-gun as usage grows.
--
-- Flagged by Supabase's `0001_unindexed_foreign_keys` database linter.

create index if not exists license_keys_by_redeemed_email
  on public.license_keys(redeemed_email);

create index if not exists workspace_integrations_by_connected_by_email
  on public.workspace_integrations(connected_by_email);

create index if not exists workspace_invites_by_created_by_email
  on public.workspace_invites(created_by_email);
