-- =========================================================================
-- Final Design Albums (Tapable Flipbook / Scrollable Lookbook + Share Links)
-- Allows agency admins to upload final designed album spreads after culling,
-- choose default tap or scroll viewing, and share a zero-login link (/album/:token).
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.final_albums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  client_name text,
  shoot_date date,
  view_mode text NOT NULL DEFAULT 'tap' CHECK (view_mode IN ('tap', 'scroll')),
  share_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  is_public boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS final_albums_company_idx ON public.final_albums(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS final_albums_project_idx ON public.final_albums(project_id);
CREATE INDEX IF NOT EXISTS final_albums_token_idx ON public.final_albums(share_token);

DROP TRIGGER IF EXISTS final_albums_touch_updated_at ON public.final_albums;
CREATE TRIGGER final_albums_touch_updated_at
  BEFORE UPDATE ON public.final_albums
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.final_album_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  album_id uuid NOT NULL REFERENCES public.final_albums(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes bigint,
  page_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS final_album_pages_album_idx
  ON public.final_album_pages(album_id, page_order, created_at);

-- Access helper for authenticated users (admins in company or assigned project client)
CREATE OR REPLACE FUNCTION public.user_can_access_album(_album_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.final_albums a
    WHERE a.id = _album_id
      AND (
        a.owner_id = auth.uid()
        OR public.is_super_admin()
        OR public.is_company_staff_or_admin_of(a.company_id)
        OR (a.project_id IS NOT NULL AND public.user_can_access_project(a.project_id))
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.user_can_access_album(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.user_can_manage_album(_album_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.final_albums a
    WHERE a.id = _album_id
      AND (
        a.owner_id = auth.uid()
        OR public.is_super_admin()
        OR public.is_company_staff_or_admin_of(a.company_id)
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.user_can_manage_album(uuid) TO authenticated;

-- RLS
ALTER TABLE public.final_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.final_album_pages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.final_albums TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.final_album_pages TO authenticated;

DROP POLICY IF EXISTS "Users can view accessible albums" ON public.final_albums;
CREATE POLICY "Users can view accessible albums"
  ON public.final_albums FOR SELECT TO authenticated
  USING (public.user_can_access_album(id));

DROP POLICY IF EXISTS "Admins manage company albums" ON public.final_albums;
CREATE POLICY "Admins manage company albums"
  ON public.final_albums FOR ALL TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.is_super_admin()
    OR public.is_company_staff_or_admin_of(company_id)
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR public.is_super_admin()
    OR public.is_company_staff_or_admin_of(company_id)
  );

DROP POLICY IF EXISTS "Users can view accessible album pages" ON public.final_album_pages;
CREATE POLICY "Users can view accessible album pages"
  ON public.final_album_pages FOR SELECT TO authenticated
  USING (public.user_can_access_album(album_id));

DROP POLICY IF EXISTS "Admins manage album pages" ON public.final_album_pages;
CREATE POLICY "Admins manage album pages"
  ON public.final_album_pages FOR ALL TO authenticated
  USING (public.user_can_manage_album(album_id))
  WITH CHECK (public.user_can_manage_album(album_id));

-- Public RPCs for zero-login /album/:token viewing
CREATE OR REPLACE FUNCTION public.get_public_album(_token uuid)
RETURNS TABLE (
  id uuid,
  title text,
  client_name text,
  shoot_date date,
  view_mode text,
  share_token uuid,
  is_public boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, a.title, a.client_name, a.shoot_date, a.view_mode, a.share_token, a.is_public, a.created_at
  FROM public.final_albums a
  WHERE a.share_token = _token
    AND a.is_public = true
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_album(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_public_album_pages(_token uuid)
RETURNS TABLE (
  id uuid,
  file_name text,
  storage_path text,
  mime_type text,
  size_bytes bigint,
  page_order integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.file_name, p.storage_path, p.mime_type, p.size_bytes, p.page_order
  FROM public.final_album_pages p
  JOIN public.final_albums a ON a.id = p.album_id
  WHERE a.share_token = _token
    AND a.is_public = true
  ORDER BY p.page_order ASC, p.created_at ASC;
$$;

GRANT EXECUTE ON FUNCTION public.list_public_album_pages(uuid) TO anon, authenticated;

-- Extend storage read helper so public & client album pages can always generate signed URLs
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

  -- Check final album pages (supports both public share links & authenticated access)
  IF EXISTS (
    SELECT 1
    FROM public.final_album_pages ap
    JOIN public.final_albums a ON a.id = ap.album_id
    WHERE ap.storage_path = _object_name
      AND (
        a.is_public = true
        OR (auth.uid() IS NOT NULL AND public.user_can_access_album(a.id))
      )
  ) THEN
    RETURN true;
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
