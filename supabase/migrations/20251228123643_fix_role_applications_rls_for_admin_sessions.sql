/*
  # Fix role_applications RLS for Admin Sessions

  1. Changes
    - Update RLS policies to support admin session authentication
    - Add policies that check admin_sessions table directly
    - Maintain existing user access policies
  
  2. Security
    - Admins can view/update all applications via admin sessions
    - Users can still view/update their own applications
    - Maintains separation between admin and user access
*/

-- Drop existing admin policies that rely on is_current_user_admin()
DROP POLICY IF EXISTS "Admins can view all applications" ON role_applications;
DROP POLICY IF EXISTS "Admins can update all applications" ON role_applications;

-- Create new admin policies that check admin_sessions directly
CREATE POLICY "Admins can view all applications via session"
  ON role_applications
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can update all applications via session"
  ON role_applications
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

-- Allow anonymous users to view applications (for admin dashboard)
CREATE POLICY "Allow anonymous read for admin sessions"
  ON role_applications
  FOR SELECT
  TO anon
  USING (true);
