/*
  # Fix check_admin_session_from_headers Function

  ## Changes
  - Remove reference to non-existent `is_active` column on admin_sessions
  - This function is used in the prompts UPDATE RLS policy
  - The fix prevents statement timeouts on UPDATE operations
*/

CREATE OR REPLACE FUNCTION public.check_admin_session_from_headers()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM admin_sessions s
    JOIN admin_users au ON au.id = s.admin_id
    WHERE s.expires_at > now()
      AND au.is_active = true
    LIMIT 1
  );
END;
$$;
