/*
  # Fix Admin Detection - Check by Email Instead of ID

  ## Problem
  Admin users in admin_users table have different UUIDs than auth.users table.
  When admin logs in with adminAuth system, they get Supabase Auth session with
  email like "admin-{uuid}@system.local", but their admin_users.id doesn't match auth.uid().

  ## Solution
  Update `is_current_user_admin()` to check if the authenticated user's email
  corresponds to an admin user. Admin auth creates users with email pattern:
  - "admin-{admin_id}@system.local"
  
  We'll extract the admin_id from email and verify it exists in admin_users.

  ## Changes
  1. Get authenticated user's email from auth.users
  2. Check if email matches pattern "admin-%@system.local"
  3. Extract UUID from email
  4. Verify this UUID exists in admin_users table

  ## Security
  - Email pattern is predictable but only admins can create these accounts
  - Pattern "admin-{uuid}@system.local" is controlled by adminAuth.ts
  - Still uses SECURITY DEFINER for table access
*/

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_email text;
  admin_id_from_email text;
  admin_exists boolean;
BEGIN
  -- Get current user's email
  SELECT email INTO current_email
  FROM auth.users
  WHERE id = auth.uid();

  -- If no email, not an admin
  IF current_email IS NULL THEN
    RETURN false;
  END IF;

  -- Check if email matches admin pattern: admin-{uuid}@system.local
  IF current_email LIKE 'admin-%@system.local' THEN
    -- Extract UUID from email (remove 'admin-' prefix and '@system.local' suffix)
    admin_id_from_email := SUBSTRING(current_email FROM 7 FOR 36);
    
    -- Check if this UUID exists in admin_users
    SELECT EXISTS (
      SELECT 1 FROM admin_users
      WHERE id::text = admin_id_from_email
      AND is_active = true
    ) INTO admin_exists;
    
    RETURN COALESCE(admin_exists, false);
  END IF;

  -- Not an admin email pattern
  RETURN false;
END;
$$;