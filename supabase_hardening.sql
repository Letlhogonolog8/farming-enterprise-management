-- ============================================================
-- AgriFarm Enterprise Suite - Production Hardening Migration
-- Apply after the base schema in supabase_schema.sql
-- ============================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------
-- USER TENANCY METADATA
-- ----------------------------------------------------------------
alter table public.users
  add column if not exists org_id uuid,
  add column if not exists farm_id uuid;

-- ----------------------------------------------------------------
-- DEFAULT ROLE ASSIGNMENT FOR NEW USERS
-- ----------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  worker_role_id uuid;
begin
  select id into worker_role_id
  from public.roles
  where lower(name) = 'worker'
  limit 1;

  insert into public.users (id, full_name, role_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    worker_role_id
  )
  on conflict (id) do update
    set full_name = excluded.full_name;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------
-- SERVER-SIDE AGGREGATION FOR DASHBOARD / REPORTS
-- ----------------------------------------------------------------
create or replace function public.get_farm_summary(p_farm_id uuid)
returns json
language sql
security definer
set search_path = public
as $$
  select json_build_object(
    'revenue', coalesce(sum(amount) filter (where transaction_type = 'income'), 0),
    'expenses', coalesce(sum(amount) filter (where transaction_type = 'expense'), 0),
    'transaction_count', count(*)
  )
  from public.transactions
  where farm_id = p_farm_id;
$$;

-- ----------------------------------------------------------------
-- LOCK DOWN OPEN RLS POLICIES
-- Assumes public.users.farm_id is populated for each authenticated user.
-- ----------------------------------------------------------------
drop policy if exists "allow_all_users" on public.users;
drop policy if exists "allow_all_livestock" on public.livestock;
drop policy if exists "allow_all_poultry_flocks" on public.poultry_flocks;
drop policy if exists "allow_all_crops" on public.crops;
drop policy if exists "allow_all_feeding_schedules" on public.feeding_schedules;
drop policy if exists "allow_all_transactions" on public.transactions;
drop policy if exists "allow_all_inventory" on public.inventory;
drop policy if exists "allow_all_purchase_orders" on public.purchase_orders;
drop policy if exists "allow_all_workflows" on public.workflows;
drop policy if exists "allow_all_alerts" on public.alerts;
drop policy if exists "allow_all_disease_scans" on public.disease_scans;
drop policy if exists "allow_all_sales_orders" on public.sales_orders;

create policy "users_self_read"
  on public.users
  for select
  using (id = auth.uid());

create policy "users_self_update"
  on public.users
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "livestock_farm_isolation"
  on public.livestock
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "poultry_farm_isolation"
  on public.poultry_flocks
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "crops_farm_isolation"
  on public.crops
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "feeding_farm_isolation"
  on public.feeding_schedules
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "transactions_farm_isolation"
  on public.transactions
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "inventory_farm_isolation"
  on public.inventory
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "purchase_orders_farm_isolation"
  on public.purchase_orders
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "workflows_farm_isolation"
  on public.workflows
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "alerts_farm_isolation"
  on public.alerts
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "disease_scans_farm_isolation"
  on public.disease_scans
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "sales_orders_farm_isolation"
  on public.sales_orders
  for all
  using (farm_id = (select farm_id from public.users where id = auth.uid()))
  with check (farm_id = (select farm_id from public.users where id = auth.uid()));

create policy "customers_org_isolation"
  on public.customers
  for all
  using (org_id = (select org_id from public.users where id = auth.uid()))
  with check (org_id = (select org_id from public.users where id = auth.uid()));

create policy "suppliers_org_isolation"
  on public.suppliers
  for all
  using (org_id = (select org_id from public.users where id = auth.uid()))
  with check (org_id = (select org_id from public.users where id = auth.uid()));
