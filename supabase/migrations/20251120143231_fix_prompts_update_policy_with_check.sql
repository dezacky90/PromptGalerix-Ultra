/*
  # Fix Prompts UPDATE Policy with WITH CHECK

  1. Changes
    - Drop existing UPDATE policy without WITH CHECK
    - Create new UPDATE policy with WITH CHECK = true
    - This ensures authenticated users can update all fields including is_locked
    
  2. Security
    - Authenticated users can update prompts
    - WITH CHECK allows the update to succeed
*/

-- Drop the old UPDATE policy
DROP POLICY IF EXISTS "Allow updates to prompts" ON prompts;

-- Create new UPDATE policy with WITH CHECK
CREATE POLICY "Authenticated users can update prompts"
  ON prompts
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);