-- =========================================================================
-- Grant super_admin unrestricted platform-wide database & storage access
-- and add admin_delete_user RPC for complete user lifecycle management.
-- =========================================================================

-- 1. Non-recursive helper to check whether the current caller is super_admin
CREATE OR REPLACE FUNCTION public.is_super_admin()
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
      AND role = 'super_admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

-- 2. Apply full-access super_admin RLS policies across all platform tables
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'companies',
    'profiles',
    'projects',
    'media_assets',
    'project_clients',
    'project_users',
    'media_likes',
    'selection_history',
    'share_tokens',
    'departments',
    'subscriptions',
    'requests',
    'company_announcements'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "Super admin full access" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "Super admin full access" ON public.%I FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin())',
        tbl
      );
    END IF;
  END LOOP;
END $$;

-- 3. Storage full access for super_admin on media bucket
DROP POLICY IF EXISTS "Super admin full media storage access" ON storage.objects;
CREATE POLICY "Super admin full media storage access"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (bucket_id = 'media' AND public.is_super_admin())
  WITH CHECK (bucket_id = 'media' AND public.is_super_admin());

-- 4. RPC: Delete a user completely (auth.users cascades to profiles & assignments)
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

  SELECT role, company_id INTO v_caller_role, v_caller_company
  FROM public.profiles
  WHERE id = auth.uid();

  SELECT role, company_id INTO v_target_role, v_target_company
  FROM public.profiles
  WHERE id = _user_id;

  IF v_caller_role = 'super_admin' THEN
    -- Super admin can delete any user (except self, checked above)
    NULL;
  ELSIF v_caller_role = 'company_admin'
    AND v_target_company IS NOT NULL
    AND v_target_company = v_caller_company
    AND v_target_role <> 'super_admin' THEN
    -- Company admin can delete non-super-admin users in their own company
    NULL;
  ELSE
    RAISE EXCEPTION 'Not authorized to delete this user.';
  END IF;

  -- Remove assigned_client_id references cleanly before deleting auth.users
  UPDATE public.projects
  SET assigned_client_id = NULL
  WHERE assigned_client_id = _user_id;

  DELETE FROM auth.users WHERE id = _user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;
