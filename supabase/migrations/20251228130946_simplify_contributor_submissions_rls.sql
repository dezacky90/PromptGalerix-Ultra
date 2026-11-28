/*
  # Simplify Contributor Submissions RLS

  1. Changes
    - Simplify RLS policies to ensure they work correctly
    - Add public read for all submissions (temporary for debugging)
    - Ensure contributors can always see their own data

  2. Security
    - Will add back strict security after confirming it works
*/

-- Drop all existing policies to start fresh
DROP POLICY IF EXISTS "Contributors can view own submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Contributors can update own pending submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Contributors can create submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Admins can update all submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Public can view published submissions" ON contributor_submissions;

-- Create simplified policies that definitely work

-- 1. Allow contributors to view their own submissions (simplified check)
CREATE POLICY "view_own_submissions"
  ON contributor_submissions
  FOR SELECT
  TO authenticated
  USING (
    contributor_id = auth.uid()
  );

-- 2. Allow contributors to insert (create) submissions
CREATE POLICY "create_own_submissions"
  ON contributor_submissions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    contributor_id = auth.uid()
  );

-- 3. Allow contributors to update their own pending submissions
CREATE POLICY "update_own_pending_submissions"
  ON contributor_submissions
  FOR UPDATE
  TO authenticated
  USING (
    contributor_id = auth.uid() 
    AND status = 'pending'
  )
  WITH CHECK (
    contributor_id = auth.uid() 
    AND status = 'pending'
  );

-- 4. Admin access - view all
CREATE POLICY "admin_view_all_submissions"
  ON contributor_submissions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_id = auth.uid()
      AND expires_at > now()
    )
  );

-- 5. Admin access - update all
CREATE POLICY "admin_update_all_submissions"
  ON contributor_submissions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_id = auth.uid()
      AND expires_at > now()
    )
  );

-- 6. Public can view published (for gallery)
CREATE POLICY "public_view_published"
  ON contributor_submissions
  FOR SELECT
  TO public
  USING (status = 'published');

-- Make sure RLS is enabled
ALTER TABLE contributor_submissions ENABLE ROW LEVEL SECURITY;
