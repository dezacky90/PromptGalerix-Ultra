/*
  # Fix Pro Tools SELECT Policy for Admin

  1. Changes
    - Drop the existing SELECT policy that only shows active tools
    - Create new SELECT policy that shows active tools to everyone
      AND all tools (including inactive) to admin sessions

  2. Security
    - Regular users only see active tools
    - Admin sessions can see all tools for management purposes
*/

DROP POLICY IF EXISTS "Anyone can view active pro tools" ON pro_tools;

CREATE POLICY "View active tools or all for admin"
  ON pro_tools
  FOR SELECT
  TO authenticated, anon
  USING (
    is_active = true
    OR EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  );
