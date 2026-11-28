/*
  # Add Function to Update Admin Auth Password

  ## Purpose
  Allow updating admin user password in auth.users for session-based authentication.

  ## Changes
  1. Create function to update admin password using session token
  2. This enables admin to authenticate with their current session token

  ## Security
  - SECURITY DEFINER to allow password updates
  - Only updates admin user passwords
*/

-- Function to update admin password
CREATE OR REPLACE FUNCTION public.update_admin_auth_password(
  admin_uuid uuid,
  new_password text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Update the password for the admin user
  UPDATE auth.users
  SET 
    encrypted_password = crypt(new_password, gen_salt('bf')),
    updated_at = NOW()
  WHERE id = admin_uuid
    AND email LIKE 'admin-%@system.local';
END;
$$;