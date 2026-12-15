-- ============================================================
-- Finance access by role
--
-- Run in the Supabase SQL Editor AFTER supabase_schema.sql,
-- supabase_hardening.sql, supabase_patch_farm_defaults.sql and
-- supabase_grants.sql. Safe to re-run.
--
-- Before this file, everyone on a farm could read and change its
-- transactions, whatever their role. After it, only Admins, Managers and
-- Accountants can. Keep the list of roles the same as canAccessRoute() in
-- lib/permissions.ts.
--
-- This takes effect immediately. If your own role is Worker you will stop
-- seeing finance figures until you change it (snippet at the bottom).
-- ============================================================

-- The app already knows this role, but the base schema never created it.
insert into public.roles (name) values ('Accountant')
on conflict (name) do nothing;

-- security definer so it works regardless of RLS on users/roles.
create or replace function public.can_access_finance()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    join public.roles r on r.id = u.role_id
    where u.id = auth.uid()
      and lower(trim(r.name)) in ('admin', 'administrator', 'manager', 'farm_manager', 'farm manager', 'accountant')
  )
$$;

revoke execute on function public.can_access_finance() from public, anon;
grant execute on function public.can_access_finance() to authenticated;

-- "as restrictive" means this must pass as well as transactions_farm_isolation,
-- so no other policy on the table can open it up again.
alter table public.transactions enable row level security;
drop policy if exists "transactions_finance_roles_only" on public.transactions;
create policy "transactions_finance_roles_only"
  on public.transactions as restrictive
  for all to public
  using ((select public.can_access_finance()))
  with check ((select public.can_access_finance()));

-- The Reports totals must follow the same rule: run the helper as the caller,
-- not as its owner (also in supabase_grants.sql; repeated in case that was missed).
alter function public.get_farm_summary(uuid) security invoker;
revoke execute on function public.get_farm_summary(uuid) from public, anon;
grant execute on function public.get_farm_summary(uuid) to authenticated;

-- ----------------------------------------------------------------
-- GIVE SOMEONE FINANCE ACCESS
-- Remove the dashes, put in their email, choose 'Admin', 'Manager' or
-- 'Accountant', and run these lines on their own. They then need to close
-- and reopen the app.
-- ----------------------------------------------------------------
-- update public.users
--    set role_id = (select id from public.roles where name = 'Admin')
--  where id = (select id from auth.users where email = 'you@example.com');

-- ----------------------------------------------------------------
-- CHECK: who can see finance now. If nobody says true, use the snippet above.
-- ----------------------------------------------------------------
select
  u.full_name,
  coalesce(r.name, 'No role') as role,
  coalesce(lower(trim(r.name)) in ('admin', 'administrator', 'manager', 'farm_manager', 'farm manager', 'accountant'), false) as sees_finance
from public.users u
left join public.roles r on r.id = u.role_id
order by sees_finance desc, u.full_name;
