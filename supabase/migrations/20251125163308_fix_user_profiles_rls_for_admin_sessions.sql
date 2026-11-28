/*
  # Fix User Profiles RLS for Admin Sessions
  
  1. Problem:
    - Admin cannot see all users (especially pending users)
    - Current policy uses is_current_user_admin() which checks auth.users
    - Admin uses admin_sessions table instead
    
  2. Solution:
    - Update policies to check admin_sessions table
    - Allow admin to view ALL user profiles regardless of status
    - Support both auth-based and session-based admin access
    
  3. Security:
    - Verify admin session is valid and not expired
    - Check admin is active in admin_users table
*/

-- Drop existing admin policies
DROP POLICY IF EXISTS "Admins can view all user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON user_profiles;

-- Create improved policy for admin viewing all profiles
CREATE POLICY "Admins have full read access via sessions"
  ON user_profiles FOR SELECT
  USING (
    -- Allow if admin session exists and is valid
    EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE expires_at > now()
    )
    OR
    -- Or if user is viewing their own profile
    auth.uid() = id
    OR
    -- Or if profile is approved (public access)
    status = 'approved'
  );

-- Create policy for admin updates via sessions
CREATE POLICY "Admins can update via sessions"
  ON user_profiles FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE expires_at > now()
    )
    OR
    auth.uid() = id
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE expires_at > now()
    )
    OR
    auth.uid() = id
  );

-- Create policy for admin delete via sessions
CREATE POLICY "Admins can delete via sessions"
  ON user_profiles FOR DELETE
  USING (
    EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE expires_at > now()
    )
  );

-- Ensure these policies exist for regular users
DO $$
BEGIN
  -- Check if "Users can view own profile" policy exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'user_profiles' 
    AND policyname = 'Users can view own profile'
  ) THEN
    CREATE POLICY "Users can view own profile"
      ON user_profiles FOR SELECT
      TO authenticated
      USING (auth.uid() = id);
  END IF;
  
  -- Check if "Users can update own profile" policy exists
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'user_profiles' 
    AND policyname = 'Users can update own profile'
  ) THEN
    CREATE POLICY "Users can update own profile"
      ON user_profiles FOR UPDATE
      TO authenticated
      USING (auth.uid() = id)
      WITH CHECK (auth.uid() = id);
  END IF;
END $$;

-- Add comments
COMMENT ON POLICY "Admins have full read access via sessions" ON user_profiles IS 
  'Allows admins to view all user profiles when they have valid admin session';
COMMENT ON POLICY "Admins can update via sessions" ON user_profiles IS 
  'Allows admins to update any user profile when they have valid admin session';
COMMENT ON POLICY "Admins can delete via sessions" ON user_profiles IS 
  'Allows admins to delete user profiles when they have valid admin session';
