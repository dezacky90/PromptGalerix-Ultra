/*
  # Add Admin Visibility Control

  ## Overview
  Add a field to control whether admin accounts are visible in public listings.
  This allows creating admin accounts that are hidden from public view.

  ## Changes
  1. Add `is_public` column to `admin_users` table
    - Controls whether admin appears in public listings
    - Defaults to `false` (hidden by default)
    - New admins will be hidden unless explicitly set to public

  2. Update RLS policies to respect visibility setting
    - Public queries should only see admins where `is_public = true`
    - Admin sessions can see all admins regardless of visibility

  ## Security
  - Maintains existing RLS policies
  - Adds additional filtering for public visibility
  - Admin sessions bypass visibility restrictions
*/

-- Add is_public column to admin_users table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'is_public'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN is_public boolean DEFAULT false;
  END IF;
END $$;

-- Add comment explaining the column
COMMENT ON COLUMN admin_users.is_public IS 'Controls whether admin account is visible in public listings. False = hidden from public view.';

-- Create index for efficient filtering
CREATE INDEX IF NOT EXISTS idx_admin_users_is_public ON admin_users(is_public) WHERE is_public = true;

-- Update existing RLS policies to respect visibility
-- Drop old policies if they exist
DROP POLICY IF EXISTS "Admins can view all admin users" ON admin_users;
DROP POLICY IF EXISTS "Public can view active admins" ON admin_users;

-- Recreate policies with visibility control
CREATE POLICY "Admin sessions can view all admins"
  ON admin_users
  FOR SELECT
  TO authenticated, anon
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'authorization'
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Public can only view public admins"
  ON admin_users
  FOR SELECT
  TO authenticated, anon
  USING (
    is_public = true 
    AND is_active = true
  );

-- Grant necessary permissions
GRANT SELECT ON admin_users TO anon, authenticated;
