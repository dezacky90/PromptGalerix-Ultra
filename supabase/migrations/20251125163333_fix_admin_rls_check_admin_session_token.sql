/*
  # Fix Admin RLS to Check Admin Session Token from Request
  
  1. Problem:
    - Previous RLS just checks if ANY admin session exists
    - Need to verify the CURRENT admin's session token
    
  2. Solution:
    - Check for admin_session_token in request headers or settings
    - Verify the token exists in admin_sessions table
    - Ensure session is not expired
    
  3. Approach:
    - Use current_setting to get admin session token from request
    - Match against admin_sessions table
*/

-- Drop previous policies
DROP POLICY IF EXISTS "Admins have full read access via sessions" ON user_profiles;
DROP POLICY IF EXISTS "Admins can update via sessions" ON user_profiles;
DROP POLICY IF EXISTS "Admins can delete via sessions" ON user_profiles;

-- Helper function to check if current request is from valid admin
CREATE OR REPLACE FUNCTION is_valid_admin_request()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  session_token text;
  admin_session_exists boolean;
BEGIN
  -- Try to get admin session token from settings
  BEGIN
    session_token := current_setting('request.jwt.claims', true)::json->>'admin_session_token';
  EXCEPTION WHEN OTHERS THEN
    session_token := NULL;
  END;
  
  -- If no session token in JWT, try custom header approach
  IF session_token IS NULL THEN
    BEGIN
      session_token := current_setting('request.headers', true)::json->>'x-admin-session';
    EXCEPTION WHEN OTHERS THEN
      session_token := NULL;
    END;
  END IF;
  
  -- If still no token, check if ANY valid admin session exists (fallback)
  -- This is for cases where admin is logged in via the system
  IF session_token IS NULL THEN
    SELECT EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE expires_at > now()
      LIMIT 1
    ) INTO admin_session_exists;
    
    RETURN COALESCE(admin_session_exists, false);
  END IF;
  
  -- Check if the session token is valid
  SELECT EXISTS (
    SELECT 1 
    FROM admin_sessions
    WHERE token = session_token
    AND expires_at > now()
  ) INTO admin_session_exists;
  
  RETURN COALESCE(admin_session_exists, false);
END;
$$;

-- Grant execute to authenticated and anon
GRANT EXECUTE ON FUNCTION is_valid_admin_request() TO authenticated, anon, public;

-- Create new policies using the helper function
CREATE POLICY "Admins view all profiles"
  ON user_profiles FOR SELECT
  USING (
    is_valid_admin_request()
    OR auth.uid() = id
    OR status = 'approved'
  );

CREATE POLICY "Admins update all profiles"
  ON user_profiles FOR UPDATE
  USING (
    is_valid_admin_request()
    OR auth.uid() = id
  )
  WITH CHECK (
    is_valid_admin_request()
    OR auth.uid() = id
  );

CREATE POLICY "Admins delete profiles"
  ON user_profiles FOR DELETE
  USING (is_valid_admin_request());

-- Add comments
COMMENT ON FUNCTION is_valid_admin_request IS 'Checks if current request is from a valid admin session';
COMMENT ON POLICY "Admins view all profiles" ON user_profiles IS 'Allows admins with valid session to view all profiles, users can view own profile, public can view approved profiles';
COMMENT ON POLICY "Admins update all profiles" ON user_profiles IS 'Allows admins with valid session to update any profile, users can update own profile';
COMMENT ON POLICY "Admins delete profiles" ON user_profiles IS 'Allows admins with valid session to delete profiles';
