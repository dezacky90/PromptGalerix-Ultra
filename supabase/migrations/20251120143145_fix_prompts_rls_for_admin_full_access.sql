/*
  # Fix Prompts RLS for Admin Full Access

  1. Changes
    - Drop existing SELECT policy that blocks admin from seeing locked content after update
    - Create new SELECT policy that allows:
      - Admins (authenticated users) to see ALL prompts regardless of lock status
      - Guest users to see only unlocked prompts
    
  2. Security
    - Authenticated users (including admins) get full visibility
    - Guest users only see unlocked content
    - Maintains security while allowing admin operations
*/

-- Drop the old restrictive SELECT policy
DROP POLICY IF EXISTS "Users can view unlocked prompts or all if authenticated" ON prompts;

-- Create new SELECT policy for admin full access
CREATE POLICY "Authenticated users see all prompts, guests see unlocked only"
  ON prompts
  FOR SELECT
  TO public
  USING (
    -- If user is authenticated, they can see everything
    (auth.uid() IS NOT NULL)
    OR 
    -- If user is not authenticated (guest), they can only see unlocked
    (auth.uid() IS NULL AND is_locked = false)
  );