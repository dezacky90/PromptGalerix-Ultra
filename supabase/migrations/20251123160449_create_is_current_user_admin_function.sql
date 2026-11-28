/*
  # Create Admin Detection Function for RLS Policies

  ## Purpose
  Creates a helper function to check if the currently authenticated Supabase Auth user
  is an admin. This enables RLS policies to grant admin permissions.

  ## How It Works
  1. Gets the current authenticated user ID from auth.uid()
  2. Checks if this user ID exists in the admin_users table
  3. Returns true if admin, false otherwise

  ## Usage in RLS Policies
  ```sql
  CREATE POLICY "Admins can update"
  ON table_name FOR UPDATE
  TO authenticated
  USING (is_current_user_admin());
  ```

  ## Security
  - SECURITY DEFINER allows function to query admin_users table
  - Only checks existence, doesn't expose sensitive data
  - Returns boolean only
*/

-- Function to check if authenticated user is admin
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_exists boolean;
BEGIN
  -- Check if auth.uid() exists in admin_users table
  SELECT EXISTS (
    SELECT 1 FROM admin_users
    WHERE id = auth.uid()
  ) INTO admin_exists;
  
  RETURN COALESCE(admin_exists, false);
END;
$$;