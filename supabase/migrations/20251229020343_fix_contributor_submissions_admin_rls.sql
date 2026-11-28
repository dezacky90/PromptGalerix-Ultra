/*
  # Fix Contributor Submissions Admin RLS

  1. Changes
    - Fix admin RLS policies for contributor_submissions
    - Use session token instead of auth.uid()
    - Allow admin to view and update all submissions

  2. Important Notes
    - Admin doesn't use Supabase auth, they have their own admin_sessions
    - Need to check against x-admin-session header
*/

-- Drop old admin policies
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admin sessions can view all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admin sessions can update all submissions" ON contributor_submissions;

-- Create new admin policies using session token from headers
CREATE POLICY "Admins can view all submissions"
  ON contributor_submissions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  );

CREATE POLICY "Admins can update all submissions"
  ON contributor_submissions FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  );