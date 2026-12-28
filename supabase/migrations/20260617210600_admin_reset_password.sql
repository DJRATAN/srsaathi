-- Create a SECURITY DEFINER function to reset user passwords by administrators
CREATE OR REPLACE FUNCTION public.admin_reset_user_password(_user_id uuid, _new_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Check if caller is super_admin or company_admin
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() 
    AND role IN ('super_admin', 'company_admin')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Update auth.users encrypted password column using bcrypt (via pgcrypto)
  UPDATE auth.users
  SET encrypted_password = crypt(_new_password, gen_salt('bf', 10))
  WHERE id = _user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_reset_user_password(uuid, text) TO authenticated;
