-- Add 'employee' role to existing enum
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'employee';

-- =========================================================================
-- DEPARTMENTS TABLE
-- =========================================================================
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  manager_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.departments enable row level security;

-- Policies for departments
create policy "Users view company departments"
  on public.departments for select to authenticated
  using (
    company_id = (select company_id from public.profiles where id = auth.uid())
    or 
    (select role from public.profiles where id = auth.uid()) = 'super_admin'
  );

create policy "Admins manage departments"
  on public.departments for all to authenticated
  using (
    (select role from public.profiles where id = auth.uid()) in ('company_admin', 'super_admin')
    and 
    (
      company_id = (select company_id from public.profiles where id = auth.uid())
      or
      (select role from public.profiles where id = auth.uid()) = 'super_admin'
    )
  );

-- =========================================================================
-- SUBSCRIPTIONS TABLE
-- =========================================================================
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade unique,
  stripe_customer_id text,
  plan text not null default 'free',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

-- Policies for subscriptions
create policy "Admins view company subscriptions"
  on public.subscriptions for select to authenticated
  using (
    (company_id = (select company_id from public.profiles where id = auth.uid())
    and (select role from public.profiles where id = auth.uid()) = 'company_admin')
    or 
    (select role from public.profiles where id = auth.uid()) = 'super_admin'
  );

create policy "Super Admins manage subscriptions"
  on public.subscriptions for all to authenticated
  using (
    (select role from public.profiles where id = auth.uid()) = 'super_admin'
  );

-- =========================================================================
-- REQUESTS TABLE (Self-Service)
-- =========================================================================
create type public.request_status as enum ('pending', 'approved', 'rejected');
create type public.request_type as enum ('leave', 'expense', 'access', 'other');

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type public.request_type not null,
  status public.request_status not null default 'pending',
  manager_id uuid references public.profiles(id) on delete set null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.requests enable row level security;

-- Policies for requests
create policy "Users view own requests"
  on public.requests for select to authenticated
  using (
    user_id = auth.uid()
    or 
    manager_id = auth.uid()
    or 
    (select role from public.profiles where id = auth.uid()) in ('company_admin', 'super_admin')
    and
    company_id = (select company_id from public.profiles where id = auth.uid())
  );

create policy "Users can insert own requests"
  on public.requests for insert to authenticated
  with check (
    user_id = auth.uid()
    and 
    company_id = (select company_id from public.profiles where id = auth.uid())
  );

create policy "Managers and Admins update requests"
  on public.requests for update to authenticated
  using (
    manager_id = auth.uid()
    or 
    (select role from public.profiles where id = auth.uid()) in ('company_admin', 'super_admin')
  )
  with check (
    company_id = (select company_id from public.profiles where id = auth.uid())
    or
    (select role from public.profiles where id = auth.uid()) = 'super_admin'
  );

-- Trigger for requests updated_at
create trigger requests_touch_updated_at
before update on public.requests
for each row execute function public.touch_updated_at();

-- Trigger for subscriptions updated_at
create trigger subscriptions_touch_updated_at
before update on public.subscriptions
for each row execute function public.touch_updated_at();
