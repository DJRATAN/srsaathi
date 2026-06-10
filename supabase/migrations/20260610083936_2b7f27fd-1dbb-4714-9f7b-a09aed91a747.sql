
-- Allow project owners to manage their own projects (in addition to tenant-based access)
CREATE POLICY "Owners can insert their projects" ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners can read their projects" ON public.projects
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

CREATE POLICY "Owners can update their projects" ON public.projects
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners can delete their projects" ON public.projects
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());
