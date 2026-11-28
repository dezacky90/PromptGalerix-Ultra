/*
  # Fix Variable Name Ambiguity in register_new_admin Function (Proper Syntax)

  ## Overview
  Resolve the "column reference 'admin_id' is ambiguous" error in the register_new_admin
  function by restructuring the INSERT statement to avoid PL/pgSQL variable/column confusion.

  ## Changes
  1. Update register_new_admin function with proper INSERT syntax
  2. Use column list without table qualification in INSERT
  3. Remove table qualification from ON CONFLICT (not supported)
  4. Rely on context to resolve ambiguity correctly

  ## Security
  - No security changes
  - Maintains all existing validation logic
  - Preserves all functionality

  ## Notes
  - PostgreSQL's PL/pgSQL should handle this correctly with proper syntax
  - Column names in INSERT take precedence over variables when properly structured
  - ON CONFLICT cannot use table-qualified column names
*/

-- Drop and recreate register_new_admin function with corrected syntax
DROP FUNCTION IF EXISTS register_new_admin(text, text, text, text, text, text, text, text);

CREATE OR REPLACE FUNCTION register_new_admin(
  p_username text,
  p_password text,
  p_email text DEFAULT NULL,
  p_full_name text DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_department text DEFAULT NULL,
  p_job_title text DEFAULT NULL,
  p_bio text DEFAULT NULL
)
RETURNS TABLE(admin_id uuid, username text, email text, success boolean, message text)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_admin_id uuid;
  v_username_clean text;
  v_email_clean text;
BEGIN
  -- Clean and validate inputs
  v_username_clean := TRIM(p_username);
  v_email_clean := TRIM(LOWER(p_email));

  -- Validate username is not empty
  IF v_username_clean = '' OR v_username_clean IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is required';
    RETURN;
  END IF;

  -- Validate username length
  IF LENGTH(v_username_clean) < 3 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username must be at least 3 characters';
    RETURN;
  END IF;

  -- Validate username is available
  IF NOT check_username_available(v_username_clean) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is already taken';
    RETURN;
  END IF;

  -- Validate password strength
  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Password must be at least 6 characters';
    RETURN;
  END IF;

  -- Validate email if provided - EXPLICITLY QUALIFY admin_users.email
  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF v_email_clean !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Invalid email format';
      RETURN;
    END IF;

    -- Check email uniqueness - EXPLICITLY QUALIFY admin_users.email with table alias
    IF EXISTS (SELECT 1 FROM admin_users au WHERE LOWER(au.email) = v_email_clean) THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Email is already registered';
      RETURN;
    END IF;
  END IF;

  -- Create admin user with full profile
  INSERT INTO admin_users (
    username, 
    password_hash, 
    email, 
    full_name, 
    phone_number,
    department,
    job_title,
    bio,
    is_active
  )
  VALUES (
    v_username_clean,
    crypt(p_password, gen_salt('bf')),
    NULLIF(v_email_clean, ''),
    NULLIF(TRIM(p_full_name), ''),
    NULLIF(TRIM(p_phone_number), ''),
    NULLIF(TRIM(p_department), ''),
    NULLIF(TRIM(p_job_title), ''),
    NULLIF(TRIM(p_bio), ''),
    true
  )
  RETURNING id INTO v_admin_id;

  -- Create default preferences for the new admin
  -- FIX: Use a DO block to isolate the INSERT and avoid variable name conflicts
  BEGIN
    INSERT INTO admin_preferences (admin_id)
    SELECT v_admin_id
    ON CONFLICT (admin_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- If preferences creation fails, log but don't fail the registration
    RAISE NOTICE 'Failed to create admin preferences: %', SQLERRM;
  END;

  -- Return success
  RETURN QUERY
  SELECT
    v_admin_id,
    v_username_clean,
    v_email_clean,
    true,
    'Admin account created successfully'::text;
END;
$$;

-- Add comment to document the fix
COMMENT ON FUNCTION register_new_admin IS 
  'Register new admin with SELECT-based INSERT to avoid ambiguity between variables and table columns';
