/*
  # Cleanup Duplicate Prompts UPDATE Policies
  
  ## Summary
  Removes old UPDATE policy that requires auth.uid(), keeping only the new policy
  that allows admin session-based updates.
  
  ## Changes
  1. Drop old "Admins have full update access to prompts" policy
  2. Keep "Users and admins can update prompts" policy
  
  ## Security
  - The remaining policy checks for either auth.uid() OR active admin session
  - More permissive but still secure
*/

-- Drop the old policy that requires authentication
DROP POLICY IF EXISTS "Admins have full update access to prompts" ON prompts;

-- Verify the new policy exists (this should not fail)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'prompts' 
    AND policyname = 'Users and admins can update prompts'
  ) THEN
    RAISE EXCEPTION 'New policy not found! Please check migration order.';
  END IF;
END $$;