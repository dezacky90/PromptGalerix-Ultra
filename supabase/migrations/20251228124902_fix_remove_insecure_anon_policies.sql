/*
  # Remove Insecure Anonymous Policies for Admin Dashboard

  1. Changes
    - Remove all "Allow anonymous read" policies that are overly permissive
    - Admin dashboard should use proper admin session authentication
    - Ensure admin users authenticate via admin_sessions table

  2. Security
    - Removes security vulnerability where anonymous users can read all data
    - Admin access must be authenticated via valid admin_sessions
    - Maintains proper data isolation and access control
*/

-- Drop insecure anonymous policies from contributor_profiles
DROP POLICY IF EXISTS "Allow anonymous read for admin dashboard" ON contributor_profiles;

-- Drop insecure anonymous policies from contributor_submissions
DROP POLICY IF EXISTS "Allow anonymous read for admin dashboard" ON contributor_submissions;

-- Drop insecure anonymous policies from role_applications
DROP POLICY IF EXISTS "Allow anonymous read for admin dashboard" ON role_applications;

-- Drop insecure anonymous policies from user_roles
DROP POLICY IF EXISTS "Allow anonymous read for admin dashboard" ON user_roles;

-- Ensure admin policies are correct for all tables
-- These policies should already exist from previous migrations

-- Verify contributor_profiles has proper admin access
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'contributor_profiles'
    AND policyname = 'Admins can view all contributor profiles via session'
  ) THEN
    CREATE POLICY "Admins can view all contributor profiles via session"
      ON contributor_profiles
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM admin_sessions
          WHERE admin_sessions.admin_id = auth.uid()
          AND admin_sessions.expires_at > now()
        )
      );
  END IF;
END $$;

-- Verify contributor_submissions has proper admin access
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'contributor_submissions'
    AND policyname = 'Admins can view all submissions'
  ) THEN
    CREATE POLICY "Admins can view all submissions"
      ON contributor_submissions FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM admin_sessions
          WHERE admin_sessions.admin_id = auth.uid()
          AND admin_sessions.expires_at > now()
        )
      );
  END IF;
END $$;

-- Verify role_applications has proper admin access
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'role_applications'
    AND policyname = 'Admins can view all applications via session'
  ) THEN
    CREATE POLICY "Admins can view all applications via session"
      ON role_applications FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM admin_sessions
          WHERE admin_sessions.admin_id = auth.uid()
          AND admin_sessions.expires_at > now()
        )
      );
  END IF;
END $$;
