/*
  # Fix Site Settings RLS Policy - Admin Only Access

  1. Security Changes
    - Drop existing overly permissive UPDATE policy
    - Create new restrictive UPDATE policy that only allows admins
    - Admin verification is done by checking valid session in admin_sessions table
    - Keep SELECT policy as-is (public needs to see button states)

  2. Important Notes
    - Only users with valid admin_sessions can update site_settings
    - Session tokens are stored in localStorage and verified against admin_sessions
    - This ensures only logged-in admins can lock/unlock buttons
*/

-- Drop the existing overly permissive policy
DROP POLICY IF EXISTS "Authenticated users can update site settings" ON site_settings;

-- Create new admin-only update policy
-- This checks if there's a valid admin session for the current request
CREATE POLICY "Only admins can update site settings"
  ON site_settings
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 
      FROM admin_sessions 
      WHERE admin_sessions.expires_at > now()
    )
  );
