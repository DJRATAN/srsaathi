-- Create a SECURITY DEFINER function to update user email, display name, and password by administrators
CREATE OR REPLACE FUNCTION public.admin_update_user_credentials(
  _user_id uuid,
  _new_email text,
  _new_display_name text,
  _new_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Check if caller is super_admin or company_admin and belongs to the same company
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles caller
    JOIN public.profiles target ON target.id = _user_id
    WHERE caller.id = auth.uid()
      AND (
        caller.role = 'super_admin' 
        OR (caller.role = 'company_admin' AND caller.company_id = target.company_id)
      )
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Update auth.users email if provided
  IF _new_email IS NOT NULL AND _new_email <> '' THEN
    UPDATE auth.users
    SET email = _new_email
    WHERE id = _user_id;
  END IF;

  -- Update auth.users encrypted password if provided
  IF _new_password IS NOT NULL AND _new_password <> '' THEN
    UPDATE auth.users
    SET encrypted_password = crypt(_new_password, gen_salt('bf', 10))
    WHERE id = _user_id;
  END IF;

  -- Update public.profiles
  UPDATE public.profiles
  SET email = COALESCE(NULLIF(_new_email, ''), email),
      display_name = COALESCE(NULLIF(_new_display_name, ''), display_name)
  WHERE id = _user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_user_credentials(uuid, text, text, text) TO authenticated;
