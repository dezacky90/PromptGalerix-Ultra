/*
  # Fix Contributor and Admin Access Comprehensive V2

  1. Changes
    - Fix contributor_submissions RLS to allow contributors to see own submissions
    - Fix user_profiles RLS for admin access
    - Update has_valid_admin_session to check properly
    - Ensure both contributor and admin dashboards work

  2. Security
    - Contributors can only see/edit their own submissions
    - Admins can see all submissions and profiles
    - No security degradation
*/

-- =====================================================
-- FIX 1: Update has_valid_admin_session function
-- =====================================================
CREATE OR REPLACE FUNCTION has_valid_admin_session()
RETURNS BOOLEAN AS $$
BEGIN
  -- Check if current user has valid admin session
  RETURN EXISTS (
    SELECT 1 
    FROM admin_sessions
    WHERE admin_sessions.admin_id = auth.uid()
    AND admin_sessions.expires_at > now()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- FIX 2: Contributor Submissions RLS
-- =====================================================

-- Drop all existing policies
DROP POLICY IF EXISTS "Contributors can view own submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Contributors can update own pending submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Contributors can create submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can view all submissions via session" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions via session" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Allow anonymous read for admin dashboard" ON contributor_submissions;
DROP POLICY IF EXISTS "Public can view published submissions" ON contributor_submissions;

-- Recreate clean policies
-- Contributors can view their own submissions
CREATE POLICY "Contributors can view own submissions"
  ON contributor_submissions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = contributor_id);

-- Contributors can insert their own submissions
CREATE POLICY "Contributors can create submissions"
  ON contributor_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = contributor_id);

-- Contributors can update their own pending submissions
CREATE POLICY "Contributors can update own pending submissions"
  ON contributor_submissions
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = contributor_id AND status = 'pending')
  WITH CHECK (auth.uid() = contributor_id AND status = 'pending');

-- Admins can view all submissions
CREATE POLICY "Admins can view all submissions"
  ON contributor_submissions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

-- Admins can update all submissions
CREATE POLICY "Admins can update all submissions"
  ON contributor_submissions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

-- Public can view published submissions
CREATE POLICY "Public can view published submissions"
  ON contributor_submissions
  FOR SELECT
  TO public
  USING (status = 'published');

-- =====================================================
-- FIX 3: User Profiles RLS for Admin
-- =====================================================

-- Drop existing problematic policies
DROP POLICY IF EXISTS "admin_view_all" ON user_profiles;
DROP POLICY IF EXISTS "admin_update_all" ON user_profiles;
DROP POLICY IF EXISTS "admin_delete_all" ON user_profiles;

-- Recreate admin policies
CREATE POLICY "admin_view_all"
  ON user_profiles
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id 
    OR status = 'approved'
    OR EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "admin_update_all"
  ON user_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "admin_delete_all"
  ON user_profiles
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

-- =====================================================
-- FIX 4: Contributor Profiles RLS
-- =====================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Contributors can view own profile" ON contributor_profiles;
DROP POLICY IF EXISTS "Contributors can update own profile" ON contributor_profiles;
DROP POLICY IF EXISTS "Contributors can insert own profile" ON contributor_profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON contributor_profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON contributor_profiles;
DROP POLICY IF EXISTS "Public can view approved profiles" ON contributor_profiles;

-- Recreate policies
CREATE POLICY "Contributors can view own profile"
  ON contributor_profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Contributors can insert own profile"
  ON contributor_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Contributors can update own profile"
  ON contributor_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all profiles"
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

CREATE POLICY "Admins can update all profiles"
  ON contributor_profiles
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Public can view official profiles"
  ON contributor_profiles
  FOR SELECT
  TO public
  USING (is_official = true);
