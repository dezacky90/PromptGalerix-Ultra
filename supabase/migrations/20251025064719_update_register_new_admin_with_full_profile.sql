/*
  # Update Admin Registration to Support Full Profile

  ## Overview
  Enhance the admin registration function to accept and store all profile fields
  during the signup process, ensuring admins have complete profiles from the start.

  ## Changes
  1. Update `register_new_admin` function to accept:
    - `p_phone_number` (text, optional) - Phone number
    - `p_department` (text, optional) - Department/team
    - `p_job_title` (text, optional) - Job title/role
    - `p_bio` (text, optional) - Biography or notes

  2. Enhanced validation:
    - All new fields are optional
    - Maintains existing validation for username, password, and email
    - Properly handles NULL values for optional fields

  ## Security
  - All validation remains in place
  - No breaking changes to existing functionality
  - RLS policies unchanged

  ## Notes
  - This allows admins to fill complete profile during registration
  - Existing admins unaffected
  - All fields can still be updated later via update_admin_profile
*/

-- Update register_new_admin function to support additional profile fields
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

  -- Validate email if provided
  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF v_email_clean !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Invalid email format';
      RETURN;
    END IF;

    -- Check email uniqueness
    IF EXISTS (SELECT 1 FROM admin_users WHERE LOWER(email) = v_email_clean) THEN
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
  INSERT INTO admin_preferences (admin_id)
  VALUES (v_admin_id)
  ON CONFLICT (admin_id) DO NOTHING;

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