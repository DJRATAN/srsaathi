-- =========================================================================
-- Allow company_admin (agency owners) to read/manage projects, media,
-- client profiles, and storage objects within their own company (including
-- projects created for their agency by super_admin).
-- =========================================================================

CREATE OR REPLACE FUNCTION public.is_company_admin_of(_company_id uuid)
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
      AND role = 'company_admin'
      AND company_id IS NOT NULL
      AND company_id = _company_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_company_admin_of(uuid) TO authenticated;

DROP POLICY IF EXISTS "Company admins manage company profiles" ON public.profiles;
CREATE POLICY "Company admins manage company profiles"
  ON public.profiles
  FOR ALL
  TO authenticated
  USING (public.is_company_admin_of(company_id) AND role <> 'super_admin')
  WITH CHECK (public.is_company_admin_of(company_id) AND role <> 'super_admin');

DROP POLICY IF EXISTS "Company admins manage company projects" ON public.projects;
CREATE POLICY "Company admins manage company projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (public.is_company_admin_of(company_id))
  WITH CHECK (public.is_company_admin_of(company_id));

DROP POLICY IF EXISTS "Company admins manage company media" ON public.media_assets;
CREATE POLICY "Company admins manage company media"
  ON public.media_assets
  FOR ALL
  TO authenticated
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
  ON storage.objects
  FOR ALL
  TO authenticated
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
