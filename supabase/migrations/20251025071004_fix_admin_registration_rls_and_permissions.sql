/*
  # Fix Admin Registration RLS and Permissions
  
  1. Changes
    - Ensure register_new_admin and check_username_available functions work properly
    - Grant necessary permissions to anon role for registration
    - Ensure SECURITY DEFINER functions can bypass RLS
    - Add explicit permissions for function execution
    
  2. Security
    - Functions run with elevated privileges (SECURITY DEFINER)
    - Direct table access still blocked by RLS
    - Only registration functions are accessible to anonymous users
    - All other admin operations still require authentication
    
  3. Notes
    - Anonymous users can ONLY register via the function
    - They cannot directly INSERT into admin_users table
    - RLS policies prevent direct table manipulation
*/

-- Ensure the functions exist and have correct permissions
GRANT EXECUTE ON FUNCTION check_username_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION register_new_admin(text, text, text, text, text, text, text, text) TO anon, authenticated;

-- Verify that the register_new_admin function is SECURITY DEFINER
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
RETURNS TABLE(out_admin_id uuid, out_username text, out_email text, out_success boolean, out_message text)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_new_admin_id uuid;
  v_username_clean text;
  v_email_clean text;
BEGIN
  -- Clean inputs
  v_username_clean := TRIM(p_username);
  v_email_clean := TRIM(LOWER(p_email));

  -- Validation: Username required
  IF v_username_clean = '' OR v_username_clean IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is required'::text;
    RETURN;
  END IF;

  -- Validation: Minimum username length
  IF LENGTH(v_username_clean) < 3 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username must be at least 3 characters'::text;
    RETURN;
  END IF;

  -- Validation: Username availability
  IF NOT check_username_available(v_username_clean) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is already taken'::text;
    RETURN;
  END IF;

  -- Validation: Password requirements
  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Password must be at least 6 characters'::text;
    RETURN;
  END IF;

  -- Validation: Email format and uniqueness (if provided)
  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF v_email_clean !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Invalid email format'::text;
      RETURN;
    END IF;

    IF EXISTS (SELECT 1 FROM admin_users au WHERE LOWER(au.email) = v_email_clean) THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Email is already registered'::text;
      RETURN;
    END IF;
  END IF;

  -- Insert new admin user (SECURITY DEFINER bypasses RLS)
  BEGIN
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
    RETURNING id INTO v_new_admin_id;
  EXCEPTION
    WHEN unique_violation THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username or email already exists'::text;
      RETURN;
    WHEN OTHERS THEN
      RAISE LOG 'Error creating admin user: %', SQLERRM;
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Failed to create admin account. Please try again.'::text;
      RETURN;
  END;

  -- Create default preferences for the new admin
  BEGIN
    INSERT INTO admin_preferences (admin_id)
    VALUES (v_new_admin_id)
    ON CONFLICT (admin_id) DO NOTHING;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE LOG 'Warning: Failed to create admin_preferences for %: %', v_new_admin_id, SQLERRM;
      -- Don't fail the registration if preferences creation fails
  END;

  -- Return success
  RETURN QUERY
  SELECT
    v_new_admin_id,
    v_username_clean,
    v_email_clean,
    true,
    'Admin account created successfully'::text;
END;
$$;

-- Ensure check_username_available is also SECURITY DEFINER
CREATE OR REPLACE FUNCTION check_username_available(p_username text)
RETURNS boolean
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 
    FROM admin_users 
    WHERE LOWER(username) = LOWER(TRIM(p_username))
  );
END;
$$;

-- Grant execute permissions again to ensure they're set
GRANT EXECUTE ON FUNCTION check_username_available(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION register_new_admin(text, text, text, text, text, text, text, text) TO anon, authenticated;

-- Ensure the pgcrypto extension is available
CREATE EXTENSION IF NOT EXISTS pgcrypto;