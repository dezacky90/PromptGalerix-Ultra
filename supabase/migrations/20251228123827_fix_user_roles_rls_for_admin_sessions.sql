/*
  # Fix user_roles RLS for Admin Sessions

  1. Changes
    - Update RLS policies to support admin session authentication
    - Add policies that check admin_sessions table directly
    - Allow anonymous access for admin dashboard
    - Maintain existing user access policies
  
  2. Security
    - Admins can manage all roles via admin sessions
    - Users can view their own roles
*/

-- Drop existing admin policies that rely on is_current_user_admin()
DROP POLICY IF EXISTS "Admins can view all roles" ON user_roles;
DROP POLICY IF EXISTS "Admins can insert roles" ON user_roles;
DROP POLICY IF EXISTS "Admins can update roles" ON user_roles;
DROP POLICY IF EXISTS "Admins can delete roles" ON user_roles;

-- Create new admin policies that check admin_sessions directly
CREATE POLICY "Admins can view all roles via session"
  ON user_roles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can insert roles via session"
  ON user_roles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can update roles via session"
  ON user_roles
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

CREATE POLICY "Admins can delete roles via session"
  ON user_roles
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

-- Allow anonymous users to view roles (for admin dashboard)
CREATE POLICY "Allow anonymous read for admin dashboard"
  ON user_roles
  FOR SELECT
  TO anon
  USING (true);
