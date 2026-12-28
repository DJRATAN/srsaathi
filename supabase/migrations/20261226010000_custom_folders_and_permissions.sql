-- =========================================================================
-- Custom Project Folders + Folder Label Overrides + Strict Role Boundaries:
--   - Admin (super_admin, company_admin, staff): full access inside agency
--     including creating, renaming, and removing custom folders & media.
--   - Client: can ONLY view assigned projects and MOVE items between folders
--     or categories; NEVER delete projects, folders, media, or storage files.
-- =========================================================================

-- 1. Custom label overrides on built-in category folders per project
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS folder_labels jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Custom project folders table
CREATE TABLE IF NOT EXISTS public.project_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT 'sky',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_folders_project_idx
  ON public.project_folders(project_id, sort_order, created_at);

-- 3. Optional folder assignment on media_assets
ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.project_folders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS media_project_folder_idx
  ON public.media_assets(project_id, folder_id);

-- 4. Role helpers
CREATE OR REPLACE FUNCTION public.is_company_staff_or_admin_of(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('company_admin', 'staff')
      AND company_id IS NOT NULL
      AND company_id = _company_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_company_staff_or_admin_of(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.user_can_manage_project(_project_id uuid)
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
        OR public.is_super_admin()
        OR public.is_company_staff_or_admin_of(p.company_id)
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.user_can_manage_project(uuid) TO authenticated;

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
        OR public.is_company_staff_or_admin_of(p.company_id)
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

-- 5. RLS for project_folders (Clients read only; Admins manage)
ALTER TABLE public.project_folders ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_folders TO authenticated;

DROP POLICY IF EXISTS "Users can view project folders" ON public.project_folders;
CREATE POLICY "Users can view project folders"
  ON public.project_folders FOR SELECT TO authenticated
  USING (public.user_can_access_project(project_id));

DROP POLICY IF EXISTS "Admins manage project folders" ON public.project_folders;
CREATE POLICY "Admins manage project folders"
  ON public.project_folders FOR ALL TO authenticated
  USING (public.user_can_manage_project(project_id))
  WITH CHECK (public.user_can_manage_project(project_id));

-- 6. Guard trigger: clients can ONLY move media (category / folder_id / sort_order)
CREATE OR REPLACE FUNCTION public.guard_client_media_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT role INTO v_role FROM public.profiles WHERE id = auth.uid();

  IF v_role = 'client' THEN
    IF NEW.project_id IS DISTINCT FROM OLD.project_id
       OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.company_id IS DISTINCT FROM OLD.company_id
       OR NEW.file_name IS DISTINCT FROM OLD.file_name
       OR NEW.storage_path IS DISTINCT FROM OLD.storage_path THEN
      RAISE EXCEPTION 'Clients can only move files between folders and categories.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS media_assets_guard_client_update ON public.media_assets;
CREATE TRIGGER media_assets_guard_client_update
  BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.guard_client_media_update();

-- 7. Full agency permissions for company_admin & staff across company resources
DROP POLICY IF EXISTS "Company admins manage company projects" ON public.projects;
CREATE POLICY "Company admins manage company projects"
  ON public.projects FOR ALL TO authenticated
  USING (public.is_company_staff_or_admin_of(company_id))
  WITH CHECK (public.is_company_staff_or_admin_of(company_id));

DROP POLICY IF EXISTS "Company admins manage company media" ON public.media_assets;
CREATE POLICY "Company admins manage company media"
  ON public.media_assets FOR ALL TO authenticated
  USING (
    public.is_company_staff_or_admin_of(company_id)
    OR public.user_can_manage_project(project_id)
  )
  WITH CHECK (
    public.is_company_staff_or_admin_of(company_id)
    OR public.user_can_manage_project(project_id)
  );

DROP POLICY IF EXISTS "Admins can manage project_clients" ON public.project_clients;
CREATE POLICY "Admins can manage project_clients"
  ON public.project_clients FOR ALL TO authenticated
  USING (public.user_can_manage_project(project_id))
  WITH CHECK (public.user_can_manage_project(project_id));

DROP POLICY IF EXISTS "Owners manage share tokens" ON public.share_tokens;
CREATE POLICY "Owners manage share tokens"
  ON public.share_tokens FOR ALL TO authenticated
  USING (owner_id = auth.uid() OR public.user_can_manage_project(project_id))
  WITH CHECK (owner_id = auth.uid() OR public.user_can_manage_project(project_id));
