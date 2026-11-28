/*
  # Fix Duplicate Admin Submission Policies

  1. Changes
    - Remove duplicate "Admins can view all submissions" policy
    - Keep only the "via session" version for consistency
    - Ensure clean RLS policy structure

  2. Security
    - Maintains admin access via session validation
    - No security degradation
*/

-- Drop the old duplicate policy (without "via session" suffix)
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;

-- Ensure the correct policy exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'contributor_submissions'
    AND policyname = 'Admins can view all submissions via session'
  ) THEN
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
  END IF;
END $$;
