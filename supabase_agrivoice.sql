-- ============================================================
-- AgriVoice AI - Phase 1: Farmer-to-Expert loop (maize)
--
-- Run in the Supabase SQL Editor AFTER supabase_schema.sql,
-- supabase_hardening.sql, supabase_patch_farm_defaults.sql and
-- supabase_grants.sql. Safe to re-run.
--
-- Then:
--   1. Set an AI key (Groq has a free tier; Gemini and OpenAI may need billing) and deploy the AI function:
--        npx supabase secrets set GROQ_API_KEY=... --remote=<project-ref>
--        (or GEMINI_API_KEY / OPENAI_API_KEY; see supabase/functions/crop-diagnose/index.ts)
--        npx supabase functions deploy crop-diagnose --remote=<project-ref>
--   2. Make at least one user an Extension Officer (snippet at the bottom).
--
-- Flow: farmer uploads photos -> crop_reports row ('submitted')
--   -> crop-diagnose function adds AI suggestions ('ai_analysed')
--   -> farmer escalates ('awaiting_expert')
--   -> extension officer verifies ('verified') or asks for more info ('needs_info')
-- ============================================================

-- ----------------------------------------------------------------
-- 1. ROLES
-- ----------------------------------------------------------------
insert into public.roles (name) values ('Extension Officer')
on conflict (name) do nothing;

-- RLS is enabled on roles but no policy existed, so the app's roles(name)
-- lookup always returned null and every user fell back to "field worker".
-- Role names are not sensitive: let signed-in users read them.
drop policy if exists "roles_read_authenticated" on public.roles;
create policy "roles_read_authenticated"
  on public.roles for select to authenticated
  using (true);

-- ----------------------------------------------------------------
-- 2. HELPERS
-- security definer so they work regardless of RLS on users/roles.
-- ----------------------------------------------------------------
create or replace function public.current_user_farm_id()
returns uuid
language sql stable security definer
set search_path = public
as $$
  select farm_id from public.users where id = auth.uid()
$$;

create or replace function public.is_extension_officer()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    join public.roles r on r.id = u.role_id
    where u.id = auth.uid()
      and lower(r.name) = 'extension officer'
  )
$$;

-- ----------------------------------------------------------------
-- 3. CROP REPORTS
-- ----------------------------------------------------------------
create table if not exists public.crop_reports (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null default public.current_user_farm_id(),
  reported_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  crop text not null default 'maize' check (crop in ('maize')),
  growth_stage text check (growth_stage in ('seedling', 'vegetative', 'tasselling', 'silking', 'grain_fill', 'mature')),
  description text not null default '' check (char_length(description) <= 2000),
  -- Storage paths in the crop-photos bucket: <reported_by>/<report id>/<n>.jpg
  photo_paths text[] not null check (cardinality(photo_paths) between 1 and 3),
  status text not null default 'submitted'
    check (status in ('submitted', 'ai_analysed', 'awaiting_expert', 'needs_info', 'verified')),

  -- AI suggestions (written only by the crop-diagnose function)
  ai_result jsonb,
  ai_model text,
  ai_analysed_at timestamptz,

  -- Escalation to an extension officer
  farmer_note text check (char_length(farmer_note) <= 2000),
  escalated_at timestamptz,

  -- Expert review
  expert_id uuid references auth.users(id) on delete set null,
  expert_diagnosis text,
  expert_notes text,
  -- How the expert rated the AI suggestion: feeds back into improving the model/knowledge base.
  expert_ai_assessment text check (expert_ai_assessment in ('agrees', 'partly', 'disagrees')),
  reviewed_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crop_reports_farm_created_idx on public.crop_reports (farm_id, created_at desc);
create index if not exists crop_reports_status_escalated_idx on public.crop_reports (status, escalated_at);
create index if not exists crop_reports_reporter_analysed_idx on public.crop_reports (reported_by, ai_analysed_at);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists crop_reports_touch_updated_at on public.crop_reports;
create trigger crop_reports_touch_updated_at
  before update on public.crop_reports
  for each row execute function public.touch_updated_at();

alter table public.crop_reports enable row level security;

-- Farm members see their farm's reports.
drop policy if exists "crop_reports_farm_read" on public.crop_reports;
create policy "crop_reports_farm_read"
  on public.crop_reports for select to authenticated
  using (farm_id = public.current_user_farm_id());

-- Extension officers see only reports a farmer chose to escalate.
drop policy if exists "crop_reports_expert_read" on public.crop_reports;
create policy "crop_reports_expert_read"
  on public.crop_reports for select to authenticated
  using (
    status in ('awaiting_expert', 'needs_info', 'verified')
    and public.is_extension_officer()
  );

-- Farm members create fresh reports for their own farm, pointing only at
-- their own uploaded photos. AI/expert fields cannot be set by the client.
drop policy if exists "crop_reports_farm_insert" on public.crop_reports;
create policy "crop_reports_farm_insert"
  on public.crop_reports for insert to authenticated
  with check (
    farm_id = public.current_user_farm_id()
    and reported_by = auth.uid()
    and status = 'submitted'
    and ai_result is null and ai_model is null and ai_analysed_at is null
    and farmer_note is null and escalated_at is null
    and expert_id is null and expert_diagnosis is null and expert_notes is null
    and expert_ai_assessment is null and reviewed_at is null
    and not exists (
      select 1 from unnest(photo_paths) as p(path)
      where p.path not like auth.uid()::text || '/' || id::text || '/%'
    )
  );

-- No UPDATE/DELETE policies: status changes go through the functions below
-- (and the crop-diagnose edge function, which uses the service role).

-- Newer Supabase projects do not grant API roles access to new tables or
-- functions automatically. Grant only what the app uses; RLS still applies.
grant select on table public.roles to authenticated;
grant select, insert on table public.crop_reports to authenticated;
-- The crop-diagnose function counts and saves AI results with the service role.
grant select, update on table public.crop_reports to service_role;
revoke execute on function public.current_user_farm_id() from public, anon;
revoke execute on function public.is_extension_officer() from public, anon;
grant execute on function public.current_user_farm_id() to authenticated;
grant execute on function public.is_extension_officer() to authenticated;

-- ----------------------------------------------------------------
-- 4. WORKFLOW FUNCTIONS
-- ----------------------------------------------------------------

-- Farmer sends a report to an extension officer (or replies to a request for more info).
create or replace function public.escalate_crop_report(p_report_id uuid, p_note text default null)
returns public.crop_reports
language plpgsql security definer
set search_path = public
as $$
declare
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_report public.crop_reports;
begin
  if v_note is not null and char_length(v_note) > 1000 then
    raise exception 'Note is too long (max 1000 characters)' using errcode = '22001';
  end if;

  update public.crop_reports
     set status = 'awaiting_expert',
         escalated_at = now(),
         farmer_note = case
           when v_note is null then farmer_note
           when farmer_note is null then v_note
           else left(farmer_note || E'\n\nReply: ' || v_note, 2000)
         end
   where id = p_report_id
     and farm_id = public.current_user_farm_id()
     and status in ('submitted', 'ai_analysed', 'needs_info')
  returning * into v_report;

  if v_report.id is null then
    raise exception 'Report not found, or it has already been sent to an expert' using errcode = 'P0002';
  end if;

  return v_report;
end;
$$;

-- Extension officer confirms a diagnosis or asks the farmer for more information.
-- Notifies the farm through the existing alerts table.
create or replace function public.review_crop_report(
  p_report_id uuid,
  p_decision text,
  p_diagnosis text default null,
  p_notes text default null,
  p_ai_assessment text default null
)
returns public.crop_reports
language plpgsql security definer
set search_path = public
as $$
declare
  v_diagnosis text := nullif(trim(coalesce(p_diagnosis, '')), '');
  v_notes text := nullif(trim(coalesce(p_notes, '')), '');
  v_report public.crop_reports;
begin
  if not public.is_extension_officer() then
    raise exception 'Only extension officers can review crop reports' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('verified', 'needs_info') then
    raise exception 'Decision must be verified or needs_info' using errcode = '22023';
  end if;
  if p_decision = 'verified' and v_diagnosis is null then
    raise exception 'Enter the confirmed diagnosis' using errcode = '22023';
  end if;
  if p_decision = 'needs_info' and v_notes is null then
    raise exception 'Tell the farmer what information you need' using errcode = '22023';
  end if;
  if p_ai_assessment is not null and p_ai_assessment not in ('agrees', 'partly', 'disagrees') then
    raise exception 'AI assessment must be agrees, partly or disagrees' using errcode = '22023';
  end if;

  update public.crop_reports
     set status = p_decision,
         expert_id = auth.uid(),
         expert_diagnosis = case when p_decision = 'verified' then v_diagnosis else null end,
         expert_notes = v_notes,
         expert_ai_assessment = coalesce(p_ai_assessment, expert_ai_assessment),
         reviewed_at = now()
   where id = p_report_id
     and status in ('awaiting_expert', 'needs_info')
  returning * into v_report;

  if v_report.id is null then
    raise exception 'Report not found, or it is not waiting for expert review' using errcode = 'P0002';
  end if;

  insert into public.alerts (farm_id, title, message, severity, alert_type)
  values (
    v_report.farm_id,
    case when p_decision = 'verified'
      then 'Expert verified your maize report'
      else 'Extension officer needs more information' end,
    case when p_decision = 'verified'
      then 'Diagnosis: ' || v_diagnosis || coalesce(E'\n' || v_notes, '')
      else v_notes end,
    case when p_decision = 'verified' then 'info' else 'medium' end,
    'crop_report'
  );

  return v_report;
end;
$$;

-- Case queue for extension officers, with the farm and reporter details the
-- farmer agreed to share when escalating. Returns nothing for other users.
create or replace function public.expert_case_queue(p_status text default 'awaiting_expert')
returns table (
  id uuid,
  status text,
  crop text,
  growth_stage text,
  description text,
  photo_paths text[],
  ai_result jsonb,
  farmer_note text,
  escalated_at timestamptz,
  created_at timestamptz,
  expert_diagnosis text,
  expert_notes text,
  expert_ai_assessment text,
  reviewed_at timestamptz,
  farm_name text,
  farm_location text,
  reporter_name text,
  reporter_phone text
)
language sql stable security definer
set search_path = public
as $$
  select
    r.id, r.status, r.crop, r.growth_stage, r.description, r.photo_paths, r.ai_result,
    r.farmer_note, r.escalated_at, r.created_at, r.expert_diagnosis, r.expert_notes,
    r.expert_ai_assessment, r.reviewed_at,
    f.name, f.location, u.full_name, u.phone
  from public.crop_reports r
  left join public.farms f on f.id = r.farm_id
  left join public.users u on u.id = r.reported_by
  where public.is_extension_officer()
    and r.status = p_status
    and r.status in ('awaiting_expert', 'needs_info', 'verified')
  order by
    case when p_status = 'verified' then r.reviewed_at end desc nulls last,
    r.escalated_at asc
  limit 100
$$;

revoke execute on function public.escalate_crop_report(uuid, text) from public, anon;
revoke execute on function public.review_crop_report(uuid, text, text, text, text) from public, anon;
revoke execute on function public.expert_case_queue(text) from public, anon;
grant execute on function public.escalate_crop_report(uuid, text) to authenticated;
grant execute on function public.review_crop_report(uuid, text, text, text, text) to authenticated;
grant execute on function public.expert_case_queue(text) to authenticated;

-- ----------------------------------------------------------------
-- 5. PHOTO STORAGE (private bucket)
-- Path: <user id>/<report id>/<n>.jpg
-- ----------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crop-photos', 'crop-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Users upload only into their own folder.
drop policy if exists "crop_photos_owner_upload" on storage.objects;
create policy "crop_photos_owner_upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'crop-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Anyone who can see a report (farm members, or officers once escalated)
-- can see its photos. The crop_reports subquery is itself filtered by RLS.
drop policy if exists "crop_photos_read" on storage.objects;
create policy "crop_photos_read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'crop-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.crop_reports r
        where r.id::text = (storage.foldername(name))[2]
      )
    )
  );

-- ----------------------------------------------------------------
-- 6. MAKE A USER AN EXTENSION OFFICER
-- Officers are removed from the farm so they cannot see its livestock,
-- finance or other records - only escalated crop reports.
-- (Re-running supabase_patch_farm_defaults.sql would re-add the default farm.)
-- ----------------------------------------------------------------
-- update public.users
--    set role_id = (select id from public.roles where name = 'Extension Officer'),
--        farm_id = null,
--        org_id = null
--  where id = (select id from auth.users where email = 'officer@example.com');
