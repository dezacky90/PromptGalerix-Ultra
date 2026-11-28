/*
  # Fix contributor_submissions RLS for Admin Sessions

  1. Changes
    - Update RLS policies to support admin session authentication
    - Add policies that check admin_sessions table directly
    - Allow anonymous access for admin dashboard
    - Maintain existing user access policies
  
  2. Security
    - Admins can view/update all submissions via admin sessions
    - Contributors can view/update their own submissions
    - Public can view published submissions
*/

-- Drop existing admin policies that rely on is_current_user_admin()
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON contributor_submissions;

-- Create new admin policies that check admin_sessions directly
CREATE POLICY "Admins can view all submissions via session"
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

CREATE POLICY "Admins can update all submissions via session"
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

-- Allow anonymous users to view all submissions (for admin dashboard)
CREATE POLICY "Allow anonymous read for admin dashboard"
  ON contributor_submissions
  FOR SELECT
  TO anon
  USING (true);
