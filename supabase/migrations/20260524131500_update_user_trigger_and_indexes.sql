-- =========================================================================
-- Update handle_new_user to assign company_id from metadata on sign up
-- This allows invited employees to be auto-assigned to their company
-- =========================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_role public.user_role;
begin
  -- Extract company_id from user metadata (set during invite/signup)
  v_company_id := (new.raw_user_meta_data->>'company_id')::uuid;
  
  -- Default role is 'employee' for invited users, 'company_admin' if no company
  if v_company_id is not null then
    v_role := coalesce(
      (new.raw_user_meta_data->>'role')::public.user_role,
      'employee'::public.user_role
    );
  else
    -- No company in metadata => this is a standalone signup, 
    -- they'll be a company_admin of their own org
    v_role := 'employee'::public.user_role;
  end if;

  insert into public.profiles (id, email, display_name, role, company_id)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)),
    v_role,
    v_company_id
  )
  on conflict (id) do update set
    email = excluded.email,
    display_name = coalesce(excluded.display_name, public.profiles.display_name),
    role = coalesce(excluded.role, public.profiles.role),
    company_id = coalesce(excluded.company_id, public.profiles.company_id);

  return new;
end;
$$;

-- =========================================================================
-- Add free subscription to existing companies that don't have one
-- =========================================================================
insert into public.subscriptions (company_id, plan, status)
select id, 'free', 'active'
from public.companies
where id not in (select company_id from public.subscriptions where company_id is not null)
on conflict do nothing;

-- =========================================================================
-- Ensure company_id is indexed for performance on profiles RLS checks
-- =========================================================================
create index if not exists profiles_company_id_idx on public.profiles(company_id);
create index if not exists requests_company_id_idx on public.requests(company_id);
create index if not exists requests_user_id_idx on public.requests(user_id);
create index if not exists departments_company_id_idx on public.departments(company_id);
