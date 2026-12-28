-- Add target_photos_no integer column to projects
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS target_photos_no integer;

-- Re-create read policy to allow owner OR assigned client to read projects
DROP POLICY IF EXISTS "Owners can read their projects" ON public.projects;
DROP POLICY IF EXISTS "Owners read own projects" ON public.projects;

CREATE POLICY "Owners and assigned clients can read projects" ON public.projects
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR assigned_client_id = auth.uid());

-- Re-create media read policy to allow project owner OR assigned client to read media_assets
DROP POLICY IF EXISTS "Owners can read their media" ON public.media_assets;
DROP POLICY IF EXISTS "Owners read own media" ON public.media_assets;

CREATE POLICY "Owners and assigned clients can read media" ON public.media_assets
  FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid() 
    OR 
    project_id IN (SELECT id FROM public.projects WHERE assigned_client_id = auth.uid())
  );

-- Recreate media update policy to allow project owner OR assigned client to update categories
DROP POLICY IF EXISTS "Owners can update their media" ON public.media_assets;
DROP POLICY IF EXISTS "Owners update own media" ON public.media_assets;

CREATE POLICY "Owners and assigned clients can update media" ON public.media_assets
  FOR UPDATE TO authenticated
  USING (
    owner_id = auth.uid() 
    OR 
    project_id IN (SELECT id FROM public.projects WHERE assigned_client_id = auth.uid())
  )
  WITH CHECK (
    owner_id = auth.uid() 
    OR 
    project_id IN (SELECT id FROM public.projects WHERE assigned_client_id = auth.uid())
  );

-- Recreate storage select policy to allow project owner OR anyone if there's a valid share token OR if they are the assigned client
DROP POLICY IF EXISTS "Share token can read media objects" ON storage.objects;
DROP POLICY IF EXISTS "Owners can read own media files" ON storage.objects;

CREATE POLICY "Owners, share tokens and assigned clients can read media objects"
  ON storage.objects FOR SELECT TO authenticated, anon
  USING (
    bucket_id = 'media' 
    AND 
    (
      -- Owner check: foldername[1] is owner_id
      auth.uid()::text = (storage.foldername(name))[1]
      -- Share token check: foldername[2] is project_id
      OR EXISTS (
        SELECT 1 FROM public.share_tokens 
        WHERE project_id = (storage.foldername(name))[2]::uuid
        AND expires_at > now()
      )
      -- Assigned client check:
      OR EXISTS (
        SELECT 1 FROM public.projects 
        WHERE id = (storage.foldername(name))[2]::uuid
        AND assigned_client_id = auth.uid()
      )
    )
  );
