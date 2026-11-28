/*
  # Fix RLS Policies for Role Applications

  1. Changes
    - Drop existing admin RLS policies that access auth.users table
    - Create new simplified admin policies using is_current_user_admin() function
    - Fix permission denied errors for admin access

  2. Security
    - Maintains secure admin-only access
    - Uses proper admin session validation
    - Prevents unauthorized access
*/

-- Drop existing admin policies
DROP POLICY IF EXISTS "Admins can view all applications" ON role_applications;
DROP POLICY IF EXISTS "Admins can update all applications" ON role_applications;
DROP POLICY IF EXISTS "Admins can view all contributor profiles" ON contributor_profiles;
DROP POLICY IF EXISTS "Admins can manage all contributor profiles" ON contributor_profiles;
DROP POLICY IF EXISTS "Admins can view all affiliate profiles" ON affiliate_profiles;
DROP POLICY IF EXISTS "Admins can manage all affiliate profiles" ON affiliate_profiles;

-- Create new simplified admin policies for role_applications
CREATE POLICY "Admins can view all applications"
  ON role_applications FOR SELECT
  TO authenticated
  USING (is_current_user_admin());

CREATE POLICY "Admins can update all applications"
  ON role_applications FOR UPDATE
  TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());

-- Create new simplified admin policies for contributor_profiles
CREATE POLICY "Admins can view all contributor profiles"
  ON contributor_profiles FOR SELECT
  TO authenticated
  USING (is_current_user_admin());

CREATE POLICY "Admins can manage all contributor profiles"
  ON contributor_profiles FOR ALL
  TO authenticated
  USING (is_current_user_admin());

-- Create new simplified admin policies for affiliate_profiles
CREATE POLICY "Admins can view all affiliate profiles"
  ON affiliate_profiles FOR SELECT
  TO authenticated
  USING (is_current_user_admin());

CREATE POLICY "Admins can manage all affiliate profiles"
  ON affiliate_profiles FOR ALL
  TO authenticated
  USING (is_current_user_admin());