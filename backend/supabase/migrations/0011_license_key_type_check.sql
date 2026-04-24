-- 0011_license_key_type_check.sql
-- Enforce the allowed values on license_keys.type at the DB layer.

alter table public.license_keys
  add constraint license_keys_type_check
  check (type in ('solo', 'workspace', 'lifetime'));
