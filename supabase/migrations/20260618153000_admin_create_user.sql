-- Create a SECURITY DEFINER function to create users by administrators
CREATE OR REPLACE FUNCTION public.admin_create_user(
  _email text,
  _password text,
  _display_name text,
  _role text,
  _company_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  -- Check if caller is super_admin or company_admin
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() 
      AND role IN ('super_admin', 'company_admin')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Verify unique email before attempting insert
  IF EXISTS (
    SELECT 1 FROM auth.users WHERE email = LOWER(_email)
  ) THEN
    RAISE EXCEPTION 'A user with this email address already exists.';
  END IF;

  -- Create user in auth.users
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
    LOWER(_email),
    crypt(_password, gen_salt('bf', 10)),
    now(),
    jsonb_build_object('provider', 'email', 'providers', array['email']),
    jsonb_build_object('display_name', _display_name, 'role', _role, 'company_id', _company_id),
    now(),
    now(),
    '',
    '',
    '',
    ''
  )
  RETURNING id INTO v_user_id;

  RETURN v_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_create_user(text, text, text, text, uuid) TO authenticated;
