/*
  # Fix Countdown Settings RLS for Admin Sessions

  1. Changes
    - Drop existing admin policy that relies on auth.jwt()
    - Create new policy that uses is_current_user_admin() helper function
    - This allows admin users with proper authentication to update countdown settings

  2. Security
    - Maintains strict admin-only access
    - Uses existing is_current_user_admin() function for authentication
    - Public users can still view active countdowns
*/

-- Drop the old policy
DROP POLICY IF EXISTS "Admins can manage countdown settings" ON countdown_settings;

-- Create new policy using is_current_user_admin() helper
CREATE POLICY "Admins can manage countdown settings"
  ON countdown_settings
  FOR ALL
  TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());
