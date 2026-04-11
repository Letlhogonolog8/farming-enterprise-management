-- ============================================================
-- AgriFarm Enterprise Suite - Complete Database Schema
-- Run this entire script in your Supabase SQL Editor:
-- https://supabase.com/dashboard -> SQL Editor -> New query
-- ============================================================

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------
-- ROLES
-- ----------------------------------------------------------------
create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

insert into public.roles (name) values
  ('Admin'),
  ('Manager'),
  ('Worker'),
  ('Viewer')
on conflict (name) do nothing;

-- ----------------------------------------------------------------
-- USERS  (mirrors auth.users, extended profile)
-- ----------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  role_id uuid references public.roles(id),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- AUDIT LOGS
-- ----------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text,
  record_id text,
  details jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- LIVESTOCK
-- ----------------------------------------------------------------
create table if not exists public.livestock (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  tag_id text,
  animal_type text,
  breed text,
  gender text,
  weight_kg numeric,
  pen_location text,
  health_status text not null default 'healthy',
  status text not null default 'active',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- POULTRY FLOCKS
-- ----------------------------------------------------------------
create table if not exists public.poultry_flocks (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  flock_name text not null,
  bird_type text,
  breed text,
  initial_count integer not null default 0,
  current_count integer not null default 0,
  house_number text,
  batch_date date,
  status text not null default 'active',
  age_weeks integer not null default 0,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- CROPS
-- ----------------------------------------------------------------
create table if not exists public.crops (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  crop_name text not null,
  variety text,
  field_name text,
  field_size_hectares numeric,
  growth_stage text not null default 'planning',
  irrigation_type text,
  status text not null default 'active',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- FEEDING SCHEDULES
-- ----------------------------------------------------------------
create table if not exists public.feeding_schedules (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  animal_group text not null,
  type text,
  feed_type text,
  quantity numeric not null default 0,
  frequency text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- TRANSACTIONS  (income & expenses)
-- ----------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  transaction_type text not null check (transaction_type in ('income', 'expense')),
  category text,
  amount numeric not null default 0,
  description text,
  transaction_date date not null default current_date,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- SUPPLIERS
-- ----------------------------------------------------------------
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid,
  name text not null,
  contact_person text,
  email text,
  phone text,
  payment_terms text,
  rating numeric default 5,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- INVENTORY
-- ----------------------------------------------------------------
create table if not exists public.inventory (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  item_name text not null,
  category text,
  sku text,
  quantity numeric not null default 0,
  unit text,
  unit_cost numeric not null default 0,
  reorder_level numeric,
  status text not null default 'in_stock',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- PURCHASE ORDERS
-- ----------------------------------------------------------------
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  supplier_id uuid references public.suppliers(id) on delete set null,
  total_amount numeric not null default 0,
  status text not null default 'draft',
  line_items jsonb not null default '[]',
  notes text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- WORKFLOWS
-- ----------------------------------------------------------------
create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  workflow_type text,
  title text not null,
  description text,
  priority text not null default 'medium',
  status text not null default 'pending',
  due_date date,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- CUSTOMERS
-- ----------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid,
  name text not null,
  company text,
  email text,
  phone text,
  customer_type text not null default 'retail',
  credit_limit numeric not null default 0,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- SALES ORDERS
-- ----------------------------------------------------------------
create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  order_number text,
  total numeric not null default 0,
  subtotal numeric not null default 0,
  status text not null default 'pending',
  payment_status text not null default 'unpaid',
  notes text,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- ALERTS
-- ----------------------------------------------------------------
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  title text not null,
  message text,
  severity text not null default 'info',
  alert_type text,
  is_resolved boolean not null default false,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- DISEASE SCANS  (AI Scanner)
-- ----------------------------------------------------------------
create table if not exists public.disease_scans (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid,
  scan_type text,
  diagnosis text,
  confidence numeric,
  severity text,
  recommendations text,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ----------------------------------------------------------------
-- Production note:
-- Do NOT create permissive "using (true)" policies here.
-- Run supabase_hardening.sql immediately after this schema to:
--   1. add tenant metadata to public.users
--   2. create secure farm-scoped policies
--   3. install a new-user trigger with default worker role
--   4. create server-side aggregation helpers
--
-- This base schema only enables RLS. No broad access policies are created.
do $$
declare
  t text;
begin
  foreach t in array array[
    'roles','users','audit_logs','livestock','poultry_flocks','crops',
    'feeding_schedules','transactions','suppliers','inventory',
    'purchase_orders','workflows','customers','sales_orders',
    'alerts','disease_scans'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
