-- Create User Role enum
create type public.user_role as enum ('super_admin', 'company_admin', 'staff', 'client');

-- Create Companies table
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  branding jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Update Profiles table
alter table public.profiles
add column role public.user_role not null default 'client',
add column company_id uuid references public.companies(id) on delete cascade;

-- Update Projects table
alter table public.projects
add column company_id uuid references public.companies(id) on delete cascade;

-- Update Media Assets table
alter table public.media_assets
add column company_id uuid references public.companies(id) on delete cascade;

-- Create Project Users (for Clients)
create table public.project_users (
  user_id uuid references public.profiles(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  primary key (user_id, project_id)
);

-- Create Media Likes
create table public.media_likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  media_id uuid references public.media_assets(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, media_id)
);

-- =========================================================================
-- DATA MIGRATION: Preserve existing data by assigning everyone their own company
-- =========================================================================

-- Create a company for every existing profile
insert into public.companies (id, name)
select id, coalesce(display_name, 'My Company') from public.profiles
on conflict do nothing;

-- Update profiles to link to their new company and make them company_admin
update public.profiles 
set company_id = id, role = 'company_admin'
where company_id is null;

-- Link existing projects to the owner's company
update public.projects 
set company_id = owner_id
where company_id is null;

-- Link existing media to the owner's company
update public.media_assets 
set company_id = owner_id
where company_id is null;

-- =========================================================================
-- RLS POLICIES FOR MULTI-TENANCY
-- =========================================================================

alter table public.companies enable row level security;
alter table public.project_users enable row level security;
alter table public.media_likes enable row level security;

-- Companies
create policy "Users view own company"
  on public.companies for select to authenticated
  using (
    id = (select company_id from public.profiles where profiles.id = auth.uid())
    or 
    (select role from public.profiles where profiles.id = auth.uid()) = 'super_admin'
  );

-- Project Users
create policy "Users view project assignments"
  on public.project_users for select to authenticated
  using (
    user_id = auth.uid() 
    or 
    (select role from public.profiles where profiles.id = auth.uid()) in ('company_admin', 'staff', 'super_admin')
  );

create policy "Admins manage project assignments"
  on public.project_users for all to authenticated
  using (
    (select role from public.profiles where profiles.id = auth.uid()) in ('company_admin', 'super_admin')
  );

-- Media Likes
create policy "Users read media likes"
  on public.media_likes for select to authenticated
  using (true);

create policy "Users insert media likes"
  on public.media_likes for insert to authenticated
  with check (user_id = auth.uid());

create policy "Users delete media likes"
  on public.media_likes for delete to authenticated
  using (user_id = auth.uid());

-- NOTE: The original `projects` and `media_assets` RLS policies rely on `owner_id = auth.uid()`.
-- For a full Multi-Tenant setup, we should modify them to allow access based on `company_id`.
-- However, we are leaving the existing policies intact for now to ensure we don't break existing 
-- application functionality before the frontend code is fully updated to handle company_id.
