/*
  # Fix Admin Lock/Unlock Permissions

  1. Add UPDATE policies for admins to modify is_locked field
    - Allow authenticated users (including admins) to update prompts
    - Allow authenticated users (including admins) to update learning_content
    - Ensure RLS allows lock status changes
  
  2. Security
    - Only authenticated users can update
    - Admin sessions are authenticated via Supabase auth
    - Maintain data integrity with proper policies
*/

-- Add UPDATE policy for prompts (allow authenticated users including admins)
DROP POLICY IF EXISTS "Authenticated users can update prompts" ON prompts;
CREATE POLICY "Authenticated users can update prompts"
  ON prompts
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Add UPDATE policy for learning_content (allow authenticated users including admins)
DROP POLICY IF EXISTS "Authenticated users can update learning content" ON learning_content;
CREATE POLICY "Authenticated users can update learning content"
  ON learning_content
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Grant necessary permissions to authenticated role
GRANT UPDATE ON prompts TO authenticated;
GRANT UPDATE ON learning_content TO authenticated;
