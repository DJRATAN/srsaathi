-- =========================================================================
-- Ensure clients (assigned_client_id or project_clients) and share tokens
-- can reliably read projects, media_assets, selection_history, and sign/read
-- storage objects in bucket 'media' without nested RLS or uuid-cast issues.
-- =========================================================================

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

-- Projects read policy for owners & clients
DROP POLICY IF EXISTS "Owners and assigned clients can read projects" ON public.projects;
CREATE POLICY "Owners and assigned clients can read projects"
  ON public.projects FOR SELECT TO authenticated
  USING (public.user_can_access_project(id));

-- Media read & category update policies for owners & clients
DROP POLICY IF EXISTS "Owners and assigned clients can read media" ON public.media_assets;
CREATE POLICY "Owners and assigned clients can read media"
  ON public.media_assets FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.user_can_access_project(project_id));

DROP POLICY IF EXISTS "Owners and assigned clients can update media" ON public.media_assets;
CREATE POLICY "Owners and assigned clients can update media"
  ON public.media_assets FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.user_can_access_project(project_id))
  WITH CHECK (owner_id = auth.uid() OR public.user_can_access_project(project_id));

-- Selection history visibility for clients & agency admins
DROP POLICY IF EXISTS "Owners read own history" ON public.selection_history;
CREATE POLICY "Owners read own history"
  ON public.selection_history FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR public.user_can_access_project(project_id));

-- Storage objects read policy for signed URLs (authenticated clients + anon review links)
DROP POLICY IF EXISTS "Owners, share tokens and assigned clients can read media objects" ON storage.objects;
CREATE POLICY "Owners, share tokens and assigned clients can read media objects"
  ON storage.objects FOR SELECT TO authenticated, anon
  USING (bucket_id = 'media' AND public.can_read_media_object(name));
