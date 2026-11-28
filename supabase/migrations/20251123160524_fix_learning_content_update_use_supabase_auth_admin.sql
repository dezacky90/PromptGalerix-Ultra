/*
  # Fix Learning Content Update Policy - Use Supabase Auth for Admin Detection

  ## Problem
  Similar to prompts - admin lock/unlock not working because RLS policy checks
  `get_admin_session_context()` which requires custom HTTP header.

  ## Solution
  Update RLS policy to use Supabase Auth session and `is_current_user_admin()` function.

  ## Changes
  1. Drop existing UPDATE policy that checks admin session context
  2. Create new UPDATE policy using Supabase Auth admin detection
  
  ## Security
  - Only authenticated admin users can update learning_content
  - Regular users cannot update learning_content
*/

-- Drop existing UPDATE policies for learning_content
DROP POLICY IF EXISTS "Admins can update learning content with active session" ON learning_content;
DROP POLICY IF EXISTS "Admin can update all learning content" ON learning_content;

-- Create new UPDATE policy using Supabase Auth
CREATE POLICY "Authenticated admins can update learning content"
ON learning_content FOR UPDATE
TO authenticated
USING (
  is_current_user_admin()
)
WITH CHECK (
  is_current_user_admin()
);