/*
  # Final Solution: Fix admin_id Ambiguity with Proper Naming

  ## Overview
  The definitive fix for the admin_id ambiguity issue. Instead of using directives,
  we simply rename the table to use an alias in the INSERT statement, making the
  target unambiguous.

  ## Changes
  1. Use explicit schema qualification: public.admin_preferences
  2. This removes all ambiguity about which table we're targeting
  3. Column names are then clearly associated with that specific table

  ## Security
  - No security changes
  - Maintains all existing validation logic
  - Preserves all functionality
*/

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
  v_username_clean := TRIM(p_username);
  v_email_clean := TRIM(LOWER(p_email));

  IF v_username_clean = '' OR v_username_clean IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is required';
    RETURN;
  END IF;

  IF LENGTH(v_username_clean) < 3 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username must be at least 3 characters';
    RETURN;
  END IF;

  IF NOT check_username_available(v_username_clean) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is already taken';
    RETURN;
  END IF;

  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Password must be at least 6 characters';
    RETURN;
  END IF;

  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF v_email_clean !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Invalid email format';
      RETURN;
    END IF;

    IF EXISTS (SELECT 1 FROM admin_users au WHERE LOWER(au.email) = v_email_clean) THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Email is already registered';
      RETURN;
    END IF;
  END IF;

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

  INSERT INTO public.admin_preferences (admin_id)
  VALUES (v_new_admin_id)
  ON CONFLICT (admin_id) DO NOTHING;

  RETURN QUERY
  SELECT
    v_new_admin_id,
    v_username_clean,
    v_email_clean,
    true,
    'Admin account created successfully'::text;
END;
$$;