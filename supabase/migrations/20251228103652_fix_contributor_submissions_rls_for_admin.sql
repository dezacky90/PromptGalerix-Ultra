/*
  # Fix Contributor Submissions RLS for Admin

  1. Changes
    - Drop existing admin RLS policies
    - Create new simplified admin policies using is_current_user_admin()
    - Ensures consistent admin access pattern

  2. Security
    - Maintains admin-only access
    - Uses standardized admin check function
*/

-- Drop existing admin policies
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON contributor_submissions;

-- Create new simplified admin policies
CREATE POLICY "Admins can view all submissions"
  ON contributor_submissions FOR SELECT
  TO authenticated
  USING (is_current_user_admin());

CREATE POLICY "Admins can update all submissions"
  ON contributor_submissions FOR UPDATE
  TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());