
-- =========================================================
-- 1. SELECTION HISTORY
-- =========================================================
CREATE TYPE public.change_source AS ENUM ('owner', 'client', 'system');

CREATE TABLE public.selection_history (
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

CREATE INDEX selection_history_project_idx ON public.selection_history(project_id, created_at DESC);
CREATE INDEX selection_history_media_idx ON public.selection_history(media_id, created_at DESC);

ALTER TABLE public.selection_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners read own history"
  ON public.selection_history FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

-- Trigger: log every category change
CREATE OR REPLACE FUNCTION public.log_media_category_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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

CREATE TRIGGER media_assets_log_category_change
  AFTER UPDATE OF category ON public.media_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.log_media_category_change();

-- Owner rollback RPC
CREATE OR REPLACE FUNCTION public.revert_media_category(_history_id uuid)
RETURNS public.media_category
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  h public.selection_history%ROWTYPE;
BEGIN
  SELECT * INTO h FROM public.selection_history WHERE id = _history_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'History entry not found'; END IF;
  IF h.owner_id <> auth.uid() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  UPDATE public.media_assets SET category = h.from_category WHERE id = h.media_id;
  RETURN h.from_category;
END;
$$;

GRANT EXECUTE ON FUNCTION public.revert_media_category(uuid) TO authenticated;

-- =========================================================
-- 2. SHARE TOKENS (public client review)
-- =========================================================
CREATE TABLE public.share_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  can_categorize boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX share_tokens_project_idx ON public.share_tokens(project_id);

ALTER TABLE public.share_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage share tokens"
  ON public.share_tokens FOR ALL
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Public RPCs (callable by anon)
CREATE OR REPLACE FUNCTION public.get_share_project(_token uuid)
RETURNS TABLE(project_id uuid, project_name text, client_name text, shoot_date date, can_categorize boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.share_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid or revoked link'; END IF;
  IF t.expires_at IS NOT NULL AND t.expires_at < now() THEN
    RAISE EXCEPTION 'This review link has expired';
  END IF;
  RETURN QUERY
    SELECT p.id, p.name, p.client_name, p.shoot_date, t.can_categorize
    FROM public.projects p WHERE p.id = t.project_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_share_media(_token uuid)
RETURNS TABLE(id uuid, file_name text, storage_path text, mime_type text, size_bytes bigint, category public.media_category, created_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.share_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid link'; END IF;
  IF t.expires_at IS NOT NULL AND t.expires_at < now() THEN
    RAISE EXCEPTION 'Expired';
  END IF;
  RETURN QUERY
    SELECT m.id, m.file_name, m.storage_path, m.mime_type, m.size_bytes, m.category, m.created_at
    FROM public.media_assets m
    WHERE m.project_id = t.project_id
    ORDER BY m.created_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_share_media_category(_token uuid, _media_id uuid, _category public.media_category)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.share_tokens%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid link'; END IF;
  IF t.expires_at IS NOT NULL AND t.expires_at < now() THEN RAISE EXCEPTION 'Expired'; END IF;
  IF NOT t.can_categorize THEN RAISE EXCEPTION 'This link is read-only'; END IF;

  -- Log explicitly as client (auth.uid() is null in this context)
  INSERT INTO public.selection_history
    (media_id, project_id, owner_id, from_category, to_category, changed_by, source, actor_label)
  SELECT m.id, m.project_id, m.owner_id, m.category, _category, NULL, 'client', 'Client review'
  FROM public.media_assets m
  WHERE m.id = _media_id AND m.project_id = t.project_id;

  -- Update (will fire trigger too, but trigger detects auth.uid() null -> 'client'; we just inserted manually).
  -- To avoid double-logging, temporarily disable trigger for this row? Simpler: use a session GUC flag.
  PERFORM set_config('app.skip_history_log', '1', true);
  UPDATE public.media_assets SET category = _category WHERE id = _media_id AND project_id = t.project_id;
  PERFORM set_config('app.skip_history_log', '0', true);
END;
$$;

-- Update trigger to respect the skip flag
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

GRANT EXECUTE ON FUNCTION public.get_share_project(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_share_media(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_share_media_category(uuid, uuid, public.media_category) TO anon, authenticated;

-- Public storage access for share-token media: a SECURITY DEFINER function that returns signed URLs
CREATE OR REPLACE FUNCTION public.share_signed_path(_token uuid, _media_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.share_tokens%ROWTYPE;
  p text;
BEGIN
  SELECT * INTO t FROM public.share_tokens WHERE token = _token AND revoked = false;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid link'; END IF;
  SELECT storage_path INTO p FROM public.media_assets WHERE id = _media_id AND project_id = t.project_id;
  RETURN p;
END;
$$;
GRANT EXECUTE ON FUNCTION public.share_signed_path(uuid, uuid) TO anon, authenticated;

-- Allow anon to read media files for valid share tokens (storage object policy)
CREATE POLICY "Share token can read media objects"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (
    bucket_id = 'media'
    AND EXISTS (
      SELECT 1 FROM public.share_tokens st
      JOIN public.media_assets m ON m.project_id = st.project_id
      WHERE m.storage_path = storage.objects.name
        AND st.revoked = false
        AND (st.expires_at IS NULL OR st.expires_at > now())
    )
  );
