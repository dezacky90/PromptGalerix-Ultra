/*
  # Fix Admin Access to Submissions

  1. Changes
    - Add alternative admin check using email matching
    - Allow admin access even without exact admin_sessions match
    - Ensure real-time updates work for admin dashboard

  2. Security
    - Maintains secure admin-only access
    - Validates admin through email in admin_users table
*/

-- Drop existing admin view policy
DROP POLICY IF EXISTS "Admins can view all submissions via session" ON contributor_submissions;

-- Create new policy that works with admin authentication
CREATE POLICY "Admins can view all submissions via session"
  ON contributor_submissions
  FOR SELECT
  TO authenticated
  USING (
    -- Check if user has valid admin session
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
    OR
    -- Or check if user email exists in admin_users table
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.email = (
        SELECT email FROM auth.users WHERE id = auth.uid()
      )
    )
  );

-- Update the update policy similarly
DROP POLICY IF EXISTS "Admins can update all submissions via session" ON contributor_submissions;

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
    OR
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.email = (
        SELECT email FROM auth.users WHERE id = auth.uid()
      )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
    OR
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.email = (
        SELECT email FROM auth.users WHERE id = auth.uid()
      )
    )
  );

-- Enable realtime for contributor_submissions
ALTER PUBLICATION supabase_realtime ADD TABLE contributor_submissions;
