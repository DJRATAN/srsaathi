-- Create project_clients table to link multiple client profiles to a single project
CREATE TABLE IF NOT EXISTS public.project_clients (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, client_id)
);

ALTER TABLE public.project_clients ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read project_clients
CREATE POLICY "Authenticated users can read project_clients" ON public.project_clients
  FOR SELECT TO authenticated
  USING (true);

-- Allow company admins to manage project_clients
CREATE POLICY "Admins can manage project_clients" ON public.project_clients
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND role IN ('super_admin', 'company_admin')
    )
  );

-- Update public.projects SELECT policy to also check project_clients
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

-- Update public.media_assets SELECT policy to also check project_clients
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

-- Update public.media_assets UPDATE policy to also check project_clients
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

-- Update storage objects SELECT policy
DROP POLICY IF EXISTS "Owners, share tokens and assigned clients can read media objects" ON storage.objects;
CREATE POLICY "Owners, share tokens and assigned clients can read media objects"
  ON storage.objects FOR SELECT TO authenticated, anon
  USING (
    bucket_id = 'media' 
    AND 
    (
      auth.uid()::text = (storage.foldername(name))[1]
      OR EXISTS (
        SELECT 1 FROM public.share_tokens 
        WHERE project_id = (storage.foldername(name))[2]::uuid
        AND expires_at > now()
      )
      OR EXISTS (
        SELECT 1 FROM public.projects 
        WHERE id = (storage.foldername(name))[2]::uuid
        AND (
          assigned_client_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.project_clients
            WHERE project_id = public.projects.id AND client_id = auth.uid()
          )
        )
      )
    )
  );
