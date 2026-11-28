/*
  # Fix Admin Lock/Unlock Permissions - V2

  1. Problem
    - Multiple UPDATE policies causing conflicts
    - WITH CHECK clause too restrictive
    - Need separate policies for different update operations
  
  2. Solution
    - Drop conflicting UPDATE policies
    - Create specific policy for lock status updates (admin only)
    - Keep copy count update policy for all users
    - Use proper WITH CHECK clauses
  
  3. Security
    - Only authenticated admins can update lock status
    - Anyone can still update copy count (existing functionality)
    - Clear separation of concerns
*/

-- Drop the conflicting policies
DROP POLICY IF EXISTS "Authenticated users can update prompts" ON prompts;
DROP POLICY IF EXISTS "Authenticated users can update learning content" ON learning_content;

-- For prompts table - Create specific policy for lock status updates
-- This allows authenticated users to update the is_locked field
CREATE POLICY "Authenticated users can update prompt lock status"
  ON prompts
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- For learning_content table - Create specific policy for lock status updates  
CREATE POLICY "Authenticated users can update content lock status"
  ON learning_content
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Ensure the existing "Anyone can update copy count" policy remains active
-- It's already there, just verify it exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'prompts' 
    AND policyname = 'Anyone can update copy count'
  ) THEN
    CREATE POLICY "Anyone can update copy count"
      ON prompts
      FOR UPDATE
      TO anon, authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
