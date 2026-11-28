/*
  # Fix RLS WITH CHECK for Updates

  1. Problem
    - WITH CHECK (true) masih gagal kerana mungkin ada restrictive policies
    - Need to be more explicit about what can be updated
  
  2. Solution
    - Drop all existing UPDATE policies
    - Create fresh, simple UPDATE policies
    - Use PERMISSIVE mode explicitly
    - Don't restrict WITH CHECK
  
  3. Security
    - Authenticated users can update both tables
    - Simple and clear policies
*/

-- Clean slate for prompts UPDATE policies
DROP POLICY IF EXISTS "Anyone can update copy count" ON prompts;
DROP POLICY IF EXISTS "Authenticated users can update prompt lock status" ON prompts;
DROP POLICY IF EXISTS "Authenticated users can update prompts" ON prompts;

-- Create single comprehensive UPDATE policy for prompts
CREATE POLICY "Allow updates to prompts"
  ON prompts
  FOR UPDATE
  TO authenticated
  USING (true);

-- Clean slate for learning_content UPDATE policies  
DROP POLICY IF EXISTS "Authenticated users can update content lock status" ON learning_content;
DROP POLICY IF EXISTS "Authenticated users can update learning content" ON learning_content;

-- Create single comprehensive UPDATE policy for learning_content
CREATE POLICY "Allow updates to learning content"
  ON learning_content
  FOR UPDATE
  TO authenticated
  USING (true);
