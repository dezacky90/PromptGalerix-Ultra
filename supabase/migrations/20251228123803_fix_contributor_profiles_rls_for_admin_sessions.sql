/*
  # Fix contributor_profiles RLS for Admin Sessions

  1. Changes
    - Update RLS policies to support admin session authentication
    - Add policies that check admin_sessions table directly
    - Allow anonymous access for admin dashboard
    - Maintain existing user access policies
  
  2. Security
    - Admins can manage all profiles via admin sessions
    - Contributors can view/update their own profiles
*/

-- Drop existing admin policies that rely on is_current_user_admin()
DROP POLICY IF EXISTS "Admins can view all contributor profiles" ON contributor_profiles;
DROP POLICY IF EXISTS "Admins can manage all contributor profiles" ON contributor_profiles;

-- Create new admin policies that check admin_sessions directly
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

CREATE POLICY "Admins can manage all contributor profiles via session"
  ON contributor_profiles
  FOR ALL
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

-- Allow anonymous users to view contributor profiles (for admin dashboard)
CREATE POLICY "Allow anonymous read for admin dashboard"
  ON contributor_profiles
  FOR SELECT
  TO anon
  USING (true);
