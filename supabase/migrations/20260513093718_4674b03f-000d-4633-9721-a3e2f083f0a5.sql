
-- Category enum
create type public.media_category as enum (
  'final','must_edit','shortlist','reject','reel','album'
);

-- Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles readable to authenticated"
  on public.profiles for select to authenticated using (true);

create policy "Users can insert own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Projects
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  client_name text,
  shoot_date date,
  cover_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index projects_owner_idx on public.projects(owner_id);

alter table public.projects enable row level security;

create policy "Owners read own projects"
  on public.projects for select to authenticated
  using (owner_id = auth.uid());

create policy "Authenticated can create projects"
  on public.projects for insert to authenticated
  with check (owner_id = auth.uid());

create policy "Owners update own projects"
  on public.projects for update to authenticated
  using (owner_id = auth.uid());

create policy "Owners delete own projects"
  on public.projects for delete to authenticated
  using (owner_id = auth.uid());

-- Media assets
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  width int,
  height int,
  category public.media_category,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index media_project_idx on public.media_assets(project_id);
create index media_project_category_idx on public.media_assets(project_id, category);

alter table public.media_assets enable row level security;

create policy "Owners read own media"
  on public.media_assets for select to authenticated
  using (owner_id = auth.uid());

create policy "Owners insert own media"
  on public.media_assets for insert to authenticated
  with check (owner_id = auth.uid());

create policy "Owners update own media"
  on public.media_assets for update to authenticated
  using (owner_id = auth.uid());

create policy "Owners delete own media"
  on public.media_assets for delete to authenticated
  using (owner_id = auth.uid());

-- updated_at trigger for projects
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_touch_updated_at
before update on public.projects
for each row execute function public.touch_updated_at();

-- Storage bucket (private)
insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;

-- Storage RLS: path layout is "{user_id}/{project_id}/{filename}"
create policy "Owners can read own media files"
  on storage.objects for select to authenticated
  using (bucket_id = 'media' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Owners can upload own media files"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Owners can update own media files"
  on storage.objects for update to authenticated
  using (bucket_id = 'media' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Owners can delete own media files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'media' and auth.uid()::text = (storage.foldername(name))[1]);
