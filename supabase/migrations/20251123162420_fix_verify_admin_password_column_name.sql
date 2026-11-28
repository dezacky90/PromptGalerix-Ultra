/*
  # Fix verify_admin_password function to use correct column name
  
  The function was trying to select 'au.id' but returning it as 'admin_id'.
  This fixes the column alias to match the return type.
*/

-- Drop and recreate the function with correct column alias
CREATE OR REPLACE FUNCTION public.verify_admin_password(
  p_username text,
  p_password text
)
RETURNS TABLE(admin_id uuid, username text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT au.id as admin_id, au.username
  FROM admin_users au
  WHERE au.username = p_username
    AND au.password_hash = crypt(p_password, au.password_hash)
    AND au.is_active = true;
END;
$$;
