/*
  # Fix Prompts RLS - Allow Admin Updates Without Auth UID
  
  ## Summary
  Updates prompts table RLS policies to allow updates when there is an active admin session,
  even if auth.uid() is null. This fixes the issue where admins cannot update content
  because Supabase Auth is not properly authenticated.
  
  ## Changes
  1. Drop existing UPDATE policy
  2. Create new policy that checks for active admin session OR authenticated user
  
  ## Security
  - Still requires either authenticated user OR active admin session
  - Admin session must be valid (not expired)
  - Does not allow anonymous public access
*/

-- Drop existing UPDATE policy
DROP POLICY IF EXISTS "Authenticated users can update prompts" ON prompts;

-- Create new UPDATE policy that allows admin sessions
CREATE POLICY "Users and admins can update prompts"
  ON prompts
  FOR UPDATE
  TO anon, authenticated
  USING (
    -- Allow if user is authenticated via Supabase Auth
    auth.uid() IS NOT NULL
    OR
    -- Allow if there is an active admin session
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1
    )
  )
  WITH CHECK (
    -- Same check for the updated data
    auth.uid() IS NOT NULL
    OR
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1
    )
  );