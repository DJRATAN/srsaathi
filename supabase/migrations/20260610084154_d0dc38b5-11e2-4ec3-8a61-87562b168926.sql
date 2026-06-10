
CREATE POLICY "Owners can insert their media" ON public.media_assets
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners can read their media" ON public.media_assets
  FOR SELECT TO authenticated USING (owner_id = auth.uid());

CREATE POLICY "Owners can update their media" ON public.media_assets
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

CREATE POLICY "Owners can delete their media" ON public.media_assets
  FOR DELETE TO authenticated USING (owner_id = auth.uid());
