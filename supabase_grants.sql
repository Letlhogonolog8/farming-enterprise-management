-- ============================================================
-- API access grants
--
-- Run in the Supabase SQL Editor AFTER supabase_schema.sql,
-- supabase_hardening.sql and supabase_patch_farm_defaults.sql.
-- Safe to re-run.
--
-- Newer Supabase projects no longer give the API roles access to tables
-- automatically. Without these grants every query from the app fails with
-- "permission denied for table ..." and the app silently shows empty data
-- and treats everyone as a field worker.
--
-- Every table below has row level security enabled, so these grants only let
-- a signed-in user reach the rows their policies allow. Nothing is granted to
-- anon (signed-out visitors).
-- ============================================================

grant usage on schema public to authenticated;

-- Farm- and organisation-scoped data (policies in supabase_hardening.sql).
grant select, insert, update, delete on table
  public.livestock,
  public.poultry_flocks,
  public.crops,
  public.feeding_schedules,
  public.transactions,
  public.inventory,
  public.purchase_orders,
  public.workflows,
  public.alerts,
  public.disease_scans,
  public.sales_orders,
  public.customers,
  public.suppliers
to authenticated;

-- Users may read their own profile and change only their own name, phone and
-- photo. role_id, farm_id and org_id stay server-controlled: granting UPDATE on
-- the whole row would let anyone make themselves an Admin or join another farm.
grant select on table public.users to authenticated;
revoke update on table public.users from authenticated;
grant update (full_name, phone, avatar_url) on table public.users to authenticated;

-- Reference data: read-only from the app.
grant select on table public.roles, public.farms, public.audit_logs to authenticated;

-- Dashboard aggregation helper. It was security definer with no check on
-- p_farm_id, so any signed-in user could read any farm's revenue. Run it as
-- the caller instead, so the transactions RLS policy limits it to their farm.
alter function public.get_farm_summary(uuid) security invoker;
revoke execute on function public.get_farm_summary(uuid) from public, anon;
grant execute on function public.get_farm_summary(uuid) to authenticated;
