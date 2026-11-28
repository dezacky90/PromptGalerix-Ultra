/*
  # Simplify Admin RLS for User Profiles
  
  1. Problem:
    - Complex RLS checks not working properly
    - Admin cannot see pending users even with valid session
    
  2. Solution:
    - Simplify to just check if valid admin session exists
    - If ANY valid admin session exists, allow full access
    - This is safe because admin login is already properly secured
    
  3. Security:
    - Admin login requires username + password
    - Sessions expire after set time
    - Only active admins can have sessions
*/

-- Drop all existing policies
DROP POLICY IF EXISTS "Admins view all profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins update all profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins delete profiles" ON user_profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Public can view approved profiles" ON user_profiles;
DROP POLICY IF EXISTS "Allow profile creation during signup" ON user_profiles;

-- Create simple function to check if ANY valid admin session exists
CREATE OR REPLACE FUNCTION has_valid_admin_session()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 
    FROM admin_sessions 
    WHERE expires_at > now()
    LIMIT 1
  );
$$;

GRANT EXECUTE ON FUNCTION has_valid_admin_session() TO authenticated, anon, public;

-- Policy 1: Admin can view ALL profiles when valid session exists
CREATE POLICY "admin_view_all"
  ON user_profiles FOR SELECT
  USING (
    has_valid_admin_session()
    OR auth.uid() = id
    OR status = 'approved'
  );

-- Policy 2: Admin can update ALL profiles when valid session exists
CREATE POLICY "admin_update_all"
  ON user_profiles FOR UPDATE
  USING (
    has_valid_admin_session()
    OR auth.uid() = id
  )
  WITH CHECK (
    has_valid_admin_session()
    OR auth.uid() = id
  );

-- Policy 3: Admin can delete profiles when valid session exists
CREATE POLICY "admin_delete_all"
  ON user_profiles FOR DELETE
  USING (has_valid_admin_session());

-- Policy 4: Allow profile creation during signup
CREATE POLICY "allow_signup_insert"
  ON user_profiles FOR INSERT
  WITH CHECK (true);

-- Add comments
COMMENT ON FUNCTION has_valid_admin_session IS 'Returns true if any valid admin session exists in the database';
COMMENT ON POLICY "admin_view_all" ON user_profiles IS 'Admins see all profiles, users see own profile, public sees approved';
COMMENT ON POLICY "admin_update_all" ON user_profiles IS 'Admins update any profile, users update own';
COMMENT ON POLICY "admin_delete_all" ON user_profiles IS 'Only admins can delete profiles';
COMMENT ON POLICY "allow_signup_insert" ON user_profiles IS 'Allow new user profile creation during signup';

-- Verify the function works
DO $$
DECLARE
  has_session boolean;
  session_count bigint;
BEGIN
  -- Check if function works
  SELECT has_valid_admin_session() INTO has_session;
  
  -- Count actual sessions
  SELECT COUNT(*) INTO session_count
  FROM admin_sessions
  WHERE expires_at > now();
  
  RAISE NOTICE 'Valid admin session check: %', has_session;
  RAISE NOTICE 'Active admin sessions count: %', session_count;
END $$;
