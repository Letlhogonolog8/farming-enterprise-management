-- AgriFarm Enterprise Suite - Farm Defaults Patch
-- Run this in Supabase SQL Editor AFTER supabase_schema.sql and supabase_hardening.sql
-- ============================================================

-- ----------------------------------------------------------------
-- DEFAULT FARMS TABLE (lightweight - just tracks farm records)
-- ----------------------------------------------------------------
create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  org_id uuid,
  name text not null,
  location text,
  created_at timestamptz not null default now()
);

alter table public.farms enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies where tablename = 'farms' and policyname = 'farms_org_isolation'
  ) then
    execute $p$
      create policy "farms_org_isolation"
        on public.farms for all
        using (org_id = (select org_id from public.users where id = auth.uid()))
        with check (org_id = (select org_id from public.users where id = auth.uid()))
    $p$;
  end if;
end $$;

-- ----------------------------------------------------------------
-- DEFAULT ORG AND FARM SEEDS
-- These UUIDs match the app's default store values so existing
-- users that already have data are not affected.
-- ----------------------------------------------------------------
insert into public.farms (id, name, location)
values ('b0000000-0000-0000-0000-000000000001', 'Riverside Ranch', 'Springfield, IL')
on conflict (id) do nothing;

-- ----------------------------------------------------------------
-- UPDATE handle_new_user() TRIGGER
-- Assigns each new user the default farm and org so farm-isolation
-- RLS policies return data immediately after signup.
-- ----------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  worker_role_id uuid;
  default_farm_id uuid := 'b0000000-0000-0000-0000-000000000001';
  default_org_id  uuid := 'a0000000-0000-0000-0000-000000000001';
begin
  select id into worker_role_id
  from public.roles
  where lower(name) = 'worker'
  limit 1;

  insert into public.users (id, full_name, role_id, farm_id, org_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    worker_role_id,
    default_farm_id,
    default_org_id
  )
  on conflict (id) do update
    set
      full_name = coalesce(excluded.full_name, public.users.full_name),
      farm_id   = coalesce(public.users.farm_id, excluded.farm_id),
      org_id    = coalesce(public.users.org_id,  excluded.org_id);

  return new;
end;
$$;

-- Re-create trigger (idempotent)
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ----------------------------------------------------------------
-- BACKFILL existing users that have NULL farm_id / org_id
-- ----------------------------------------------------------------
update public.users
set
  farm_id = coalesce(farm_id, 'b0000000-0000-0000-0000-000000000001'),
  org_id  = coalesce(org_id,  'a0000000-0000-0000-0000-000000000001')
where farm_id is null or org_id is null;
