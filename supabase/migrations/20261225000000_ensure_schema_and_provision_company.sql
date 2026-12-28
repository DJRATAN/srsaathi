-- =========================================================================
-- Ensure all app-required columns, login company listing policy, and
-- provision_company RPC exist in fresh or migrated Supabase projects.
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Ensure extra columns on companies
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS company_type text,
  ADD COLUMN IF NOT EXISTS subscription_plan text DEFAULT 'BASIC',
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS owner_name text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS theme_color text DEFAULT '#0ea5e9',
  ADD COLUMN IF NOT EXISTS logo_url text;

CREATE UNIQUE INDEX IF NOT EXISTS companies_slug_unique_idx
  ON public.companies (slug)
  WHERE slug IS NOT NULL;

-- 2. Ensure extra columns on profiles & projects
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS timezone text,
  ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS assigned_client_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_photos_no integer;

-- 3. Allow unauthenticated login page (/login) to list company names & logos
DROP POLICY IF EXISTS "Public can list companies for login" ON public.companies;
CREATE POLICY "Public can list companies for login"
  ON public.companies
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 4. Provision Company + Primary Admin RPC (used by /super-admin)
CREATE OR REPLACE FUNCTION public.provision_company(
  p_name text,
  p_slug text,
  p_email text,
  p_phone text,
  p_address text,
  p_theme_color text,
  p_admin_name text,
  p_admin_email text,
  p_admin_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_company_id uuid;
  v_admin_id uuid;
  v_slug text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'super_admin'
  ) THEN
    RETURN jsonb_build_object('error', 'Only Super Admins can provision organizations.');
  END IF;

  IF coalesce(trim(p_name), '') = '' THEN
    RETURN jsonb_build_object('error', 'Organization name is required.');
  END IF;
  IF coalesce(trim(p_admin_email), '') = '' THEN
    RETURN jsonb_build_object('error', 'Admin email is required.');
  END IF;
  IF coalesce(length(p_admin_password), 0) < 6 THEN
    RETURN jsonb_build_object('error', 'Admin password must be at least 6 characters.');
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(trim(p_admin_email))) THEN
    RETURN jsonb_build_object('error', 'An account with this admin email already exists.');
  END IF;

  v_slug := coalesce(
    nullif(trim(p_slug), ''),
    regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g')
  );
  v_slug := trim(both '-' from v_slug);

  INSERT INTO public.companies (
    name, slug, email, phone, address, theme_color, owner_name, subscription_plan, status
  )
  VALUES (
    trim(p_name),
    nullif(v_slug, ''),
    nullif(trim(p_email), ''),
    nullif(trim(p_phone), ''),
    nullif(trim(p_address), ''),
    coalesce(nullif(trim(p_theme_color), ''), '#0ea5e9'),
    nullif(trim(p_admin_name), ''),
    'BASIC',
    'ACTIVE'
  )
  RETURNING id INTO v_company_id;

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    gen_random_uuid(),
    'authenticated',
    'authenticated',
    lower(trim(p_admin_email)),
    crypt(p_admin_password, gen_salt('bf', 10)),
    now(),
    jsonb_build_object('provider', 'email', 'providers', array['email']),
    jsonb_build_object(
      'display_name', coalesce(nullif(trim(p_admin_name), ''), split_part(p_admin_email, '@', 1)),
      'role', 'company_admin',
      'company_id', v_company_id
    ),
    now(),
    now(),
    '',
    '',
    '',
    ''
  )
  RETURNING id INTO v_admin_id;

  INSERT INTO auth.identities (
    id,
    user_id,
    identity_data,
    provider,
    provider_id,
    last_sign_in_at,
    created_at,
    updated_at
  )
  VALUES (
    gen_random_uuid(),
    v_admin_id,
    jsonb_build_object('sub', v_admin_id::text, 'email', lower(trim(p_admin_email))),
    'email',
    v_admin_id::text,
    now(),
    now(),
    now()
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO public.profiles (id, email, display_name, role, company_id)
  VALUES (
    v_admin_id,
    lower(trim(p_admin_email)),
    coalesce(nullif(trim(p_admin_name), ''), split_part(p_admin_email, '@', 1)),
    'company_admin',
    v_company_id
  )
  ON CONFLICT (id) DO UPDATE SET
    email = excluded.email,
    display_name = excluded.display_name,
    role = 'company_admin',
    company_id = v_company_id;

  INSERT INTO public.subscriptions (company_id, plan, status)
  VALUES (v_company_id, 'free', 'active')
  ON CONFLICT (company_id) DO NOTHING;

  RETURN jsonb_build_object('company_id', v_company_id, 'admin_id', v_admin_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.provision_company(text, text, text, text, text, text, text, text, text) TO authenticated;
