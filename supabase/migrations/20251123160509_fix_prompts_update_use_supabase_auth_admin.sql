/*
  # Fix Prompts Update Policy - Use Supabase Auth for Admin Detection

  ## Problem
  Admin lock/unlock not working because RLS policy checks `get_admin_session_context()`
  which requires custom HTTP header that Supabase JS client doesn't support.

  ## Solution
  Update RLS policy to use Supabase Auth session and check if authenticated user
  is an admin via `is_current_user_admin()` function.

  ## Changes
  1. Drop existing UPDATE policy that checks admin session context
  2. Create new UPDATE policy that checks:
     - User is authenticated with Supabase Auth
     - User is an admin (via is_current_user_admin())
  
  ## Security
  - Only authenticated admin users can update prompts
  - Regular users cannot update prompts
  - Function `is_current_user_admin()` checks admin_users table
*/

-- Drop existing UPDATE policies
DROP POLICY IF EXISTS "Admins can update prompts with active session" ON prompts;
DROP POLICY IF EXISTS "Admin can update all prompts" ON prompts;

-- Create new UPDATE policy using Supabase Auth
CREATE POLICY "Authenticated admins can update prompts"
ON prompts FOR UPDATE
TO authenticated
USING (
  -- Allow update if user is an admin
  is_current_user_admin()
)
WITH CHECK (
  -- Same check for the new values
  is_current_user_admin()
);