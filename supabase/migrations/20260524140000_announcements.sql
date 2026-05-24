-- ==============================================================================
-- Migration: Create Company Announcements Table
-- ==============================================================================

create table if not exists public.company_announcements (
    id uuid default gen_random_uuid() primary key,
    company_id uuid not null references public.companies(id) on delete cascade,
    author_id uuid not null references public.profiles(id) on delete cascade,
    title text not null,
    content text not null,
    is_pinned boolean default false,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Indexes for efficient querying
create index if not exists company_announcements_company_id_idx on public.company_announcements(company_id);
create index if not exists company_announcements_created_at_idx on public.company_announcements(created_at desc);

-- RLS Policies
alter table public.company_announcements enable row level security;

create policy "Users can view announcements for their company"
    on public.company_announcements for select
    using (company_id in (
        select company_id from public.profiles where id = auth.uid()
    ));

create policy "Company admins can create announcements"
    on public.company_announcements for insert
    with check (
        company_id in (
            select company_id from public.profiles where id = auth.uid() and (role = 'company_admin' or role = 'super_admin')
        )
    );

create policy "Company admins can update announcements"
    on public.company_announcements for update
    using (
        company_id in (
            select company_id from public.profiles where id = auth.uid() and (role = 'company_admin' or role = 'super_admin')
        )
    );

create policy "Company admins can delete announcements"
    on public.company_announcements for delete
    using (
        company_id in (
            select company_id from public.profiles where id = auth.uid() and (role = 'company_admin' or role = 'super_admin')
        )
    );
