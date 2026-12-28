-- =========================================================================
-- SRsaathi — Complete Consolidated Supabase Setup Script
-- Run this entire script ONCE in your NEW Supabase Dashboard -> SQL Editor.
-- Project: mnxuaphlenraikhlengq
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -------------------------------------------------------------------------
-- 1. ENUMS
-- -------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.media_category AS ENUM ('final', 'must_edit', 'shortlist', 'reject', 'reel', 'album');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('super_admin', 'company_admin', 'staff', 'client', 'employee');
EXCEPTION WHEN duplicate_object THEN
  ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'employee';
END $$;

DO $$ BEGIN
  CREATE TYPE public.change_source AS ENUM ('owner', 'client', 'system');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.request_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.request_type AS ENUM ('leave', 'expense', 'access', 'other');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -------------------------------------------------------------------------
-- 2. UTILITY TRIGGER FUNCTION
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -------------------------------------------------------------------------
-- 3. CORE TABLES
-- -------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text,
  company_type text,
  subscription_plan text DEFAULT 'BASIC',
  status text DEFAULT 'ACTIVE',
  owner_name text,
  email text,
  phone text,
  address text,
  theme_color text DEFAULT '#0ea5e9',
  logo_url text,
  branding jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS companies_slug_unique_idx
  ON public.companies (slug) WHERE slug IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text,
  avatar_url text,
  timezone text,
  is_super_admin boolean NOT NULL DEFAULT false,
  role public.user_role NOT NULL DEFAULT 'client',
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS profiles_company_id_idx ON public.profiles(company_id);

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  assigned_client_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  client_name text,
  shoot_date date,
  cover_path text,
  target_photos_no integer,
  folder_labels jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS projects_owner_idx ON public.projects(owner_id);

DROP TRIGGER IF EXISTS projects_touch_updated_at ON public.projects;
CREATE TRIGGER projects_touch_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.project_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT 'sky',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_folders_project_idx ON public.project_folders(project_id, sort_order, created_at);

CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  folder_id uuid REFERENCES public.project_folders(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes bigint,
  width int,
  height int,
  category public.media_category,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS media_project_idx ON public.media_assets(project_id);
CREATE INDEX IF NOT EXISTS media_project_category_idx ON public.media_assets(project_id, category);
CREATE INDEX IF NOT EXISTS media_project_folder_idx ON public.media_assets(project_id, folder_id);

CREATE TABLE IF NOT EXISTS public.project_users (
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, project_id)
);

CREATE TABLE IF NOT EXISTS public.project_clients (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, client_id)
);

CREATE TABLE IF NOT EXISTS public.media_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_id uuid REFERENCES public.media_assets(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, media_id)
);

CREATE TABLE IF NOT EXISTS public.selection_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  from_category public.media_category,
  to_category public.media_category,
  changed_by uuid,
  source public.change_source NOT NULL DEFAULT 'owner',
  actor_label text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS selection_history_project_idx ON public.selection_history(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS selection_history_media_idx ON public.selection_history(media_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.share_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  can_categorize boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS share_tokens_project_idx ON public.share_tokens(project_id);

CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  manager_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS departments_company_id_idx ON public.departments(company_id);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE UNIQUE,
  stripe_customer_id text,
  plan text NOT NULL DEFAULT 'free',
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS subscriptions_touch_updated_at ON public.subscriptions;
CREATE TRIGGER subscriptions_touch_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type public.request_type NOT NULL,
  status public.request_status NOT NULL DEFAULT 'pending',
  manager_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS requests_company_id_idx ON public.requests(company_id);
CREATE INDEX IF NOT EXISTS requests_user_id_idx ON public.requests(user_id);

DROP TRIGGER IF EXISTS requests_touch_updated_at ON public.requests;
CREATE TRIGGER requests_touch_updated_at
  BEFORE UPDATE ON public.requests
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.company_announcements (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  is_pinned boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS company_announcements_company_id_idx ON public.company_announcements(company_id);
CREATE INDEX IF NOT EXISTS company_announcements_created_at_idx ON public.company_announcements(created_at DESC);

-- -------------------------------------------------------------------------
-- 4. AUTH & HISTORY TRIGGERS
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id uuid;
  v_role public.user_role;
BEGIN
  v_company_id := NULLIF(new.raw_user_meta_data->>'company_id', '')::uuid;

  IF v_company_id IS NOT NULL THEN
    v_role := COALESCE(
      NULLIF(new.raw_user_meta_data->>'role', '')::public.user_role,
      'employee'::public.user_role
    );
  ELSE
    v_role := COALESCE(
      NULLIF(new.raw_user_meta_data->>'role', '')::public.user_role,
      'employee'::public.user_role
    );
  END IF;

  INSERT INTO public.profiles (id, email, display_name, role, company_id)
  VALUES (
    new.id,
    new.email,
    COALESCE(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    v_role,
    v_company_id
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email,
    display_name = COALESCE(excluded.display_name, public.profiles.display_name),
    role = COALESCE(excluded.role, public.profiles.role),
    company_id = COALESCE(excluded.company_id, public.profiles.company_id);

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.log_media_category_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.skip_history_log', true) = '1' THEN
    RETURN NEW;
  END IF;
  IF NEW.category IS DISTINCT FROM OLD.category THEN
    INSERT INTO public.selection_history
      (media_id, project_id, owner_id, from_category, to_category, changed_by, source, actor_label)
    VALUES (
      NEW.id, NEW.project_id, NEW.owner_id, OLD.category, NEW.category,
      auth.uid(),
      CASE WHEN auth.uid() = NEW.owner_id THEN 'owner'::public.change_source
           WHEN auth.uid() IS NULL THEN 'client'::public.change_source
           ELSE 'system'::public.change_source END,
      NULL
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS media_assets_log_category_change ON public.media_assets;
CREATE TRIGGER media_assets_log_category_change
  AFTER UPDATE OF category ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.log_media_category_change();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_updated_at() FROM public, anon, authenticated;

-- -------------------------------------------------------------------------
-- 5. STORAGE BUCKET
-- -------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('media', 'media', false)
ON CONFLICT (id) DO NOTHING;

-- -------------------------------------------------------------------------
-- 6. ENABLE RLS & HELPER
-- -------------------------------------------------------------------------
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.selection_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.share_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_announcements ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'super_admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.is_company_admin_of(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'company_admin'
      AND company_id IS NOT NULL
      AND company_id = _company_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_company_admin_of(uuid) TO authenticated;

-- -------------------------------------------------------------------------
-- 7. RLS POLICIES
-- -------------------------------------------------------------------------
-- Companies (public read for /login tenant picker)
DROP POLICY IF EXISTS "Public can list companies for login" ON public.companies;
CREATE POLICY "Public can list companies for login"
  ON public.companies FOR SELECT TO anon, authenticated USING (true);

-- Profiles
DROP POLICY IF EXISTS "Profiles readable to authenticated" ON public.profiles;
CREATE POLICY "Profiles readable to authenticated"
  ON public.profiles FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Projects
DROP POLICY IF EXISTS "Owners and assigned clients can read projects" ON public.projects;
CREATE POLICY "Owners and assigned clients can read projects" ON public.projects
  FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR assigned_client_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.project_clients
      WHERE project_id = public.projects.id AND client_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Owners can insert their projects" ON public.projects;
CREATE POLICY "Owners can insert their projects" ON public.projects
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners update own projects" ON public.projects;
CREATE POLICY "Owners update own projects" ON public.projects
  FOR UPDATE TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners delete own projects" ON public.projects;
CREATE POLICY "Owners delete own projects" ON public.projects
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- Media Assets
DROP POLICY IF EXISTS "Owners and assigned clients can read media" ON public.media_assets;
CREATE POLICY "Owners and assigned clients can read media" ON public.media_assets
  FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR project_id IN (
      SELECT id FROM public.projects
      WHERE assigned_client_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.project_clients
        WHERE project_id = public.projects.id AND client_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Owners can insert their media" ON public.media_assets;
CREATE POLICY "Owners can insert their media" ON public.media_assets
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners and assigned clients can update media" ON public.media_assets;
CREATE POLICY "Owners and assigned clients can update media" ON public.media_assets
  FOR UPDATE TO authenticated
  USING (
    owner_id = auth.uid()
    OR project_id IN (
      SELECT id FROM public.projects
      WHERE assigned_client_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.project_clients
        WHERE project_id = public.projects.id AND client_id = auth.uid()
      )
    )
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR project_id IN (
      SELECT id FROM public.projects
      WHERE assigned_client_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.project_clients
        WHERE project_id = public.projects.id AND client_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "Owners delete own media" ON public.media_assets;
CREATE POLICY "Owners delete own media" ON public.media_assets
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

-- Project Users & Project Clients
DROP POLICY IF EXISTS "Users view project assignments" ON public.project_users;
CREATE POLICY "Users view project assignments" ON public.project_users
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (SELECT role FROM public.profiles WHERE profiles.id = auth.uid()) IN ('company_admin', 'staff', 'super_admin')
  );

DROP POLICY IF EXISTS "Admins manage project assignments" ON public.project_users;
CREATE POLICY "Admins manage project assignments" ON public.project_users
  FOR ALL TO authenticated
  USING (
    (SELECT role FROM public.profiles WHERE profiles.id = auth.uid()) IN ('company_admin', 'super_admin')
  );

DROP POLICY IF EXISTS "Authenticated users can read project_clients" ON public.project_clients;
CREATE POLICY "Authenticated users can read project_clients" ON public.project_clients
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins can manage project_clients" ON public.project_clients;
CREATE POLICY "Admins can manage project_clients" ON public.project_clients
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role IN ('super_admin', 'company_admin')
    )
  );

-- Media Likes, Selection History, Share Tokens
DROP POLICY IF EXISTS "Users read media likes" ON public.media_likes;
CREATE POLICY "Users read media likes" ON public.media_likes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users insert media likes" ON public.media_likes;
CREATE POLICY "Users insert media likes" ON public.media_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users delete media likes" ON public.media_likes;
CREATE POLICY "Users delete media likes" ON public.media_likes FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Owners read own history" ON public.selection_history;
CREATE POLICY "Owners read own history" ON public.selection_history FOR SELECT TO authenticated USING (owner_id = auth.uid());

DROP POLICY IF EXISTS "Owners manage share tokens" ON public.share_tokens;
CREATE POLICY "Owners manage share tokens" ON public.share_tokens FOR ALL TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

-- Departments, Subscriptions, Requests, Announcements
DROP POLICY IF EXISTS "Users view company departments" ON public.departments;
CREATE POLICY "Users view company departments" ON public.departments FOR SELECT TO authenticated
  USING (company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) OR public.is_super_admin());

DROP POLICY IF EXISTS "Admins manage departments" ON public.departments;
CREATE POLICY "Admins manage departments" ON public.departments FOR ALL TO authenticated
  USING (
    (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('company_admin', 'super_admin')
    AND (company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) OR public.is_super_admin())
  );

DROP POLICY IF EXISTS "Admins view company subscriptions" ON public.subscriptions;
CREATE POLICY "Admins view company subscriptions" ON public.subscriptions FOR SELECT TO authenticated
  USING (
    (company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid())
      AND (SELECT role FROM public.profiles WHERE id = auth.uid()) = 'company_admin')
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Users view own requests" ON public.requests;
CREATE POLICY "Users view own requests" ON public.requests FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR manager_id = auth.uid()
    OR ((SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('company_admin', 'super_admin')
      AND company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

DROP POLICY IF EXISTS "Users can insert own requests" ON public.requests;
CREATE POLICY "Users can insert own requests" ON public.requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Managers and Admins update requests" ON public.requests;
CREATE POLICY "Managers and Admins update requests" ON public.requests FOR UPDATE TO authenticated
  USING (manager_id = auth.uid() OR (SELECT role FROM public.profiles WHERE id = auth.uid()) IN ('company_admin', 'super_admin'))
  WITH CHECK (company_id = (SELECT company_id FROM public.profiles WHERE id = auth.uid()) OR public.is_super_admin());

DROP POLICY IF EXISTS "Users can view announcements for their company" ON public.company_announcements;
CREATE POLICY "Users can view announcements for their company" ON public.company_announcements FOR SELECT
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Company admins can create announcements" ON public.company_announcements;
CREATE POLICY "Company admins can create announcements" ON public.company_announcements FOR INSERT
  WITH CHECK (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role IN ('company_admin', 'super_admin')));

DROP POLICY IF EXISTS "Company admins can update announcements" ON public.company_announcements;
CREATE POLICY "Company admins can update announcements" ON public.company_announcements FOR UPDATE
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role IN ('company_admin', 'super_admin')));

DROP POLICY IF EXISTS "Company admins can delete announcements" ON public.company_announcements;
CREATE POLICY "Company admins can delete announcements" ON public.company_announcements FOR DELETE
  USING (company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid() AND role IN ('company_admin', 'super_admin')));

-- Super Admin Full Access across all tables
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'companies', 'profiles', 'projects', 'media_assets', 'project_clients',
    'project_users', 'media_likes', 'selection_history', 'share_tokens',
    'departments', 'subscriptions', 'requests', 'company_announcements'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Super admin full access" ON public.%I', tbl);
    EXECUTE format(
      'CREATE POLICY "Super admin full access" ON public.%I FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin())',
      tbl
    );
  END LOOP;
END $$;

-- Storage policies
CREATE OR REPLACE FUNCTION public.user_can_access_project(_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.projects p
    WHERE p.id = _project_id
      AND (
        p.owner_id = auth.uid()
        OR p.assigned_client_id = auth.uid()
        OR public.is_super_admin()
        OR public.is_company_admin_of(p.company_id)
        OR EXISTS (
          SELECT 1
          FROM public.project_clients pc
          WHERE pc.project_id = p.id
            AND pc.client_id = auth.uid()
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.user_can_access_project(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_read_media_object(_object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_parts text[];
  v_project_id uuid;
BEGIN
  IF auth.uid() IS NOT NULL AND public.is_super_admin() THEN
    RETURN true;
  END IF;

  v_parts := storage.foldername(_object_name);

  IF v_parts[1] IS NOT NULL AND auth.uid() IS NOT NULL AND auth.uid()::text = v_parts[1] THEN
    RETURN true;
  END IF;

  IF v_parts[2] IS NOT NULL AND v_parts[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_project_id := v_parts[2]::uuid;
    IF auth.uid() IS NOT NULL AND public.user_can_access_project(v_project_id) THEN
      RETURN true;
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.share_tokens st
      WHERE st.project_id = v_project_id
        AND st.revoked = false
        AND (st.expires_at IS NULL OR st.expires_at > now())
    ) THEN
      RETURN true;
    END IF;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.media_assets m
    WHERE m.storage_path = _object_name
      AND (
        (auth.uid() IS NOT NULL AND (m.owner_id = auth.uid() OR public.user_can_access_project(m.project_id)))
        OR EXISTS (
          SELECT 1
          FROM public.share_tokens st
          WHERE st.project_id = m.project_id
            AND st.revoked = false
            AND (st.expires_at IS NULL OR st.expires_at > now())
        )
      )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_read_media_object(text) TO anon, authenticated;

DROP POLICY IF EXISTS "Owners, share tokens and assigned clients can read media objects" ON storage.objects;
CREATE POLICY "Owners, share tokens and assigned clients can read media objects"
  ON storage.objects FOR SELECT TO authenticated, anon
  USING (bucket_id = 'media' AND public.can_read_media_object(name));

DROP POLICY IF EXISTS "Owners can upload own media files" ON storage.objects;
CREATE POLICY "Owners can upload own media files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'media' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Owners can update own media files" ON storage.objects;
CREATE POLICY "Owners can update own media files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'media' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Owners can delete own media files" ON storage.objects;
CREATE POLICY "Owners can delete own media files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'media' AND auth.uid()::text = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Super admin full media storage access" ON storage.objects;
CREATE POLICY "Super admin full media storage access"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'media' AND public.is_super_admin())
  WITH CHECK (bucket_id = 'media' AND public.is_super_admin());

DROP POLICY IF EXISTS "Company admins manage company profiles" ON public.profiles;
CREATE POLICY "Company admins manage company profiles"
  ON public.profiles FOR ALL TO authenticated
  USING (public.is_company_admin_of(company_id) AND role <> 'super_admin')
  WITH CHECK (public.is_company_admin_of(company_id) AND role <> 'super_admin');

DROP POLICY IF EXISTS "Company admins manage company projects" ON public.projects;
CREATE POLICY "Company admins manage company projects"
  ON public.projects FOR ALL TO authenticated
  USING (public.is_company_admin_of(company_id))
  WITH CHECK (public.is_company_admin_of(company_id));

ALTER TABLE public.project_folders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view project folders" ON public.project_folders;
CREATE POLICY "Users can view project folders"
  ON public.project_folders FOR SELECT TO authenticated
  USING (public.user_can_access_project(project_id));

DROP POLICY IF EXISTS "Admins manage project folders" ON public.project_folders;
CREATE POLICY "Admins manage project folders"
  ON public.project_folders FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (p.owner_id = auth.uid() OR public.is_company_admin_of(p.company_id))
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (p.owner_id = auth.uid() OR public.is_company_admin_of(p.company_id))
    )
  );

DROP POLICY IF EXISTS "Company admins manage company media" ON public.media_assets;
CREATE POLICY "Company admins manage company media"
  ON public.media_assets FOR ALL TO authenticated
  USING (
    public.is_company_admin_of(company_id)
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = public.media_assets.project_id
        AND public.is_company_admin_of(p.company_id)
    )
  )
  WITH CHECK (
    public.is_company_admin_of(company_id)
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = public.media_assets.project_id
        AND public.is_company_admin_of(p.company_id)
    )
  );

DROP POLICY IF EXISTS "Company admins read company storage objects" ON storage.objects;
DROP POLICY IF EXISTS "Company admins manage company storage objects" ON storage.objects;
CREATE POLICY "Company admins manage company storage objects"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'media'
    AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = (storage.foldername(name))[2]::uuid
        AND public.is_company_admin_of(p.company_id)
    )
  )
  WITH CHECK (
    bucket_id = 'media'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = (storage.foldername(name))[2]::uuid
          AND public.is_company_admin_of(p.company_id)
      )
    )
  );

-- -------------------------------------------------------------------------
-- 8. RPC FUNCTIONS
-- -------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.revert_media_category(_history_id uuid)
RETURNS public.media_category
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE h public.selection_history%ROWTYPE;
BEGIN
  SELECT * INTO h FROM public.selection_history WHERE id = _history_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'History entry not found'; END IF;
  IF h.owner_id <> auth.uid() AND NOT public.is_super_admin() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  UPDATE public.media_assets SET category = h.from_category WHERE id = h.media_id;
  RETURN h.from_category;
END;
$$;
GRANT EXECUTE ON FUNCTION public.revert_media_category(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_share_project(_token uuid)
RETURNS TABLE(project_id uuid, project_name text, client_name text, shoot_date date, can_categorize boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t public.share_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or revoked link'; END IF;
  IF t.expires_at IS NOT NULL AND t.expires_at < now() THEN RAISE EXCEPTION 'This review link has expired'; END IF;
  RETURN QUERY SELECT p.id, p.name, p.client_name, p.shoot_date, t.can_categorize FROM public.projects p WHERE p.id = t.project_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_share_project(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_share_media(_token uuid)
RETURNS TABLE(id uuid, file_name text, storage_path text, mime_type text, size_bytes bigint, category public.media_category, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t public.share_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid link'; END IF;
  IF t.expires_at IS NOT NULL AND t.expires_at < now() THEN RAISE EXCEPTION 'Expired'; END IF;
  RETURN QUERY
    SELECT m.id, m.file_name, m.storage_path, m.mime_type, m.size_bytes, m.category, m.created_at
    FROM public.media_assets m WHERE m.project_id = t.project_id ORDER BY m.created_at ASC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.list_share_media(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_share_media_category(_token uuid, _media_id uuid, _category public.media_category)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t public.share_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid link'; END IF;
  IF t.expires_at IS NOT NULL AND t.expires_at < now() THEN RAISE EXCEPTION 'Expired'; END IF;
  IF NOT t.can_categorize THEN RAISE EXCEPTION 'This link is read-only'; END IF;

  INSERT INTO public.selection_history
    (media_id, project_id, owner_id, from_category, to_category, changed_by, source, actor_label)
  SELECT m.id, m.project_id, m.owner_id, m.category, _category, NULL, 'client', 'Client review'
  FROM public.media_assets m WHERE m.id = _media_id AND m.project_id = t.project_id;

  PERFORM set_config('app.skip_history_log', '1', true);
  UPDATE public.media_assets SET category = _category WHERE id = _media_id AND project_id = t.project_id;
  PERFORM set_config('app.skip_history_log', '0', true);
END;
$$;
GRANT EXECUTE ON FUNCTION public.set_share_media_category(uuid, uuid, public.media_category) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.share_signed_path(_token uuid, _media_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE t public.share_tokens%ROWTYPE; p text;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid link'; END IF;
  SELECT storage_path INTO p FROM public.media_assets WHERE id = _media_id AND project_id = t.project_id;
  RETURN p;
END;
$$;
GRANT EXECUTE ON FUNCTION public.share_signed_path(uuid, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_user(
  _email text,
  _password text,
  _display_name text,
  _role text,
  _company_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE v_user_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('super_admin', 'company_admin')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE email = lower(_email)) THEN
    RAISE EXCEPTION 'A user with this email address already exists.';
  END IF;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
    lower(_email), crypt(_password, gen_salt('bf', 10)), now(),
    jsonb_build_object('provider', 'email', 'providers', array['email']),
    jsonb_build_object('display_name', _display_name, 'role', _role, 'company_id', _company_id),
    now(), now(), '', '', '', ''
  )
  RETURNING id INTO v_user_id;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), v_user_id,
    jsonb_build_object('sub', v_user_id::text, 'email', lower(_email)),
    'email', v_user_id::text, now(), now(), now()
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO public.profiles (id, email, display_name, role, company_id)
  VALUES (
    v_user_id,
    lower(trim(_email)),
    coalesce(nullif(trim(_display_name), ''), split_part(_email, '@', 1)),
    _role::public.user_role,
    _company_id
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email,
    display_name = excluded.display_name,
    role = excluded.role,
    company_id = excluded.company_id;

  RETURN v_user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_create_user(text, text, text, text, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reset_user_password(_user_id uuid, _new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('super_admin', 'company_admin')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE auth.users SET encrypted_password = crypt(_new_password, gen_salt('bf', 10)) WHERE id = _user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_user_credentials(
  _user_id uuid, _new_email text, _new_display_name text, _new_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles caller
    JOIN public.profiles target ON target.id = _user_id
    WHERE caller.id = auth.uid()
      AND (caller.role = 'super_admin' OR (caller.role = 'company_admin' AND caller.company_id = target.company_id))
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF _new_email IS NOT NULL AND _new_email <> '' THEN
    UPDATE auth.users SET email = lower(_new_email) WHERE id = _user_id;
  END IF;

  IF _new_password IS NOT NULL AND _new_password <> '' THEN
    UPDATE auth.users SET encrypted_password = crypt(_new_password, gen_salt('bf', 10)) WHERE id = _user_id;
  END IF;

  UPDATE public.profiles
  SET email = COALESCE(NULLIF(lower(_new_email), ''), email),
      display_name = COALESCE(NULLIF(_new_display_name, ''), display_name)
  WHERE id = _user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_update_user_credentials(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_user(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_caller_role public.user_role;
  v_caller_company uuid;
  v_target_role public.user_role;
  v_target_company uuid;
BEGIN
  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account.';
  END IF;

  SELECT role, company_id INTO v_caller_role, v_caller_company FROM public.profiles WHERE id = auth.uid();
  SELECT role, company_id INTO v_target_role, v_target_company FROM public.profiles WHERE id = _user_id;

  IF v_caller_role = 'super_admin' THEN
    NULL;
  ELSIF v_caller_role = 'company_admin'
    AND v_target_company IS NOT NULL
    AND v_target_company = v_caller_company
    AND v_target_role <> 'super_admin' THEN
    NULL;
  ELSE
    RAISE EXCEPTION 'Not authorized to delete this user.';
  END IF;

  UPDATE public.projects SET assigned_client_id = NULL WHERE assigned_client_id = _user_id;
  DELETE FROM auth.users WHERE id = _user_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.provision_company(
  p_name text, p_slug text, p_email text, p_phone text, p_address text,
  p_theme_color text, p_admin_name text, p_admin_email text, p_admin_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_company_id uuid;
  v_admin_id uuid;
  v_slug text;
BEGIN
  IF NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('error', 'Only Super Admins can provision organizations.');
  END IF;
  IF coalesce(trim(p_name), '') = '' THEN
    RETURN jsonb_build_object('error', 'Organization name is required.');
  END IF;
  IF coalesce(trim(p_admin_email), '') = '' THEN
    RETURN jsonb_build_object('error', 'Admin email is required.');
  END IF;
  IF coalesce(length(p_admin_password), 0) < 6 THEN
    RETURN jsonb_build_object('error', 'Admin password must be at least 6 characters.');
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(trim(p_admin_email))) THEN
    RETURN jsonb_build_object('error', 'An account with this admin email already exists.');
  END IF;

  v_slug := coalesce(nullif(trim(p_slug), ''), regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  v_slug := trim(both '-' from v_slug);

  INSERT INTO public.companies (name, slug, email, phone, address, theme_color, owner_name, subscription_plan, status)
  VALUES (
    trim(p_name), nullif(v_slug, ''), nullif(trim(p_email), ''), nullif(trim(p_phone), ''),
    nullif(trim(p_address), ''), coalesce(nullif(trim(p_theme_color), ''), '#0ea5e9'),
    nullif(trim(p_admin_name), ''), 'BASIC', 'ACTIVE'
  )
  RETURNING id INTO v_company_id;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
    lower(trim(p_admin_email)), crypt(p_admin_password, gen_salt('bf', 10)), now(),
    jsonb_build_object('provider', 'email', 'providers', array['email']),
    jsonb_build_object('display_name', coalesce(nullif(trim(p_admin_name), ''), split_part(p_admin_email, '@', 1)), 'role', 'company_admin', 'company_id', v_company_id),
    now(), now(), '', '', '', ''
  )
  RETURNING id INTO v_admin_id;

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES (
    gen_random_uuid(), v_admin_id,
    jsonb_build_object('sub', v_admin_id::text, 'email', lower(trim(p_admin_email))),
    'email', v_admin_id::text, now(), now(), now()
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO public.profiles (id, email, display_name, role, company_id)
  VALUES (
    v_admin_id, lower(trim(p_admin_email)),
    coalesce(nullif(trim(p_admin_name), ''), split_part(p_admin_email, '@', 1)),
    'company_admin', v_company_id
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email, display_name = excluded.display_name, role = 'company_admin', company_id = v_company_id;

  INSERT INTO public.subscriptions (company_id, plan, status)
  VALUES (v_company_id, 'free', 'active')
  ON CONFLICT (company_id) DO NOTHING;

  RETURN jsonb_build_object('company_id', v_company_id, 'admin_id', v_admin_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.provision_company(text, text, text, text, text, text, text, text, text) TO authenticated;

-- -------------------------------------------------------------------------
-- 9. SCHEMA & TABLE GRANTS (Required by PostgREST; RLS still enforces rows)
-- -------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.companies TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated, service_role;

