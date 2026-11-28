/*
  # Fix Ambiguous Email Column Reference

  ## Overview
  Resolve the "column reference 'email' is ambiguous" error by explicitly qualifying
  all email column references in database functions and queries. Both admin_users and
  user_profiles tables have an email column, which can cause ambiguity in certain contexts.

  ## Changes
  1. Update register_new_admin function to explicitly qualify email column references
  2. Update check email uniqueness queries with proper table qualification
  3. Ensure all functions use fully qualified column names where ambiguity could occur

  ## Security
  - No changes to security policies
  - Maintains existing validation logic
  - Preserves all existing functionality

  ## Notes
  - This fix ensures PostgreSQL can always determine which table's email column to use
  - Prevents ambiguity errors when multiple tables with email columns are in scope
  - All existing email validation and uniqueness checks remain intact
*/

-- Drop existing register_new_admin functions
DROP FUNCTION IF EXISTS register_new_admin(text, text, text, text);
DROP FUNCTION IF EXISTS register_new_admin(text, text, text, text, text, text, text, text);

-- Recreate register_new_admin function with properly qualified email references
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

-- Update update_admin_profile function with properly qualified email references
CREATE OR REPLACE FUNCTION update_admin_profile(
  p_admin_id uuid,
  p_full_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_department text DEFAULT NULL,
  p_job_title text DEFAULT NULL,
  p_bio text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL
)
RETURNS TABLE(success boolean, message text, admin_data jsonb)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_updated_admin jsonb;
  v_email_clean text;
BEGIN
  -- Clean email if provided
  v_email_clean := TRIM(LOWER(p_email));
  
  -- Check email uniqueness if changing email - EXPLICITLY QUALIFY admin_users.email
  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF EXISTS (
      SELECT 1 FROM admin_users au 
      WHERE LOWER(au.email) = v_email_clean 
      AND au.id != p_admin_id
    ) THEN
      RETURN QUERY SELECT false, 'Email is already registered to another admin'::text, NULL::jsonb;
      RETURN;
    END IF;
  END IF;

  -- Update admin user record with provided fields - use table alias
  UPDATE admin_users au
  SET
    full_name = COALESCE(p_full_name, au.full_name),
    email = COALESCE(NULLIF(v_email_clean, ''), au.email),
    phone_number = COALESCE(p_phone_number, au.phone_number),
    department = COALESCE(p_department, au.department),
    job_title = COALESCE(p_job_title, au.job_title),
    bio = COALESCE(p_bio, au.bio),
    avatar_url = COALESCE(p_avatar_url, au.avatar_url)
  WHERE au.id = p_admin_id
  RETURNING jsonb_build_object(
    'id', au.id,
    'username', au.username,
    'full_name', au.full_name,
    'email', au.email,
    'phone_number', au.phone_number,
    'department', au.department,
    'job_title', au.job_title,
    'bio', au.bio,
    'avatar_url', au.avatar_url
  ) INTO v_updated_admin;

  IF v_updated_admin IS NULL THEN
    RETURN QUERY SELECT false, 'Admin not found'::text, NULL::jsonb;
    RETURN;
  END IF;

  -- Log the activity
  PERFORM log_admin_activity(
    p_admin_id,
    'profile_update',
    'Updated profile information',
    'admin_users',
    p_admin_id,
    NULL,
    NULL
  );

  RETURN QUERY SELECT true, 'Profile updated successfully'::text, v_updated_admin;
END;
$$;

-- Update create_auth_user_for_admin to avoid email variable name conflict
CREATE OR REPLACE FUNCTION public.create_auth_user_for_admin(admin_uuid uuid, admin_username text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  auth_user_email text;  -- Renamed to avoid any confusion with email columns
  temp_password text;
BEGIN
  auth_user_email := 'admin-' || admin_uuid::text || '@system.local';
  temp_password := encode(gen_random_bytes(32), 'hex');
  
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = admin_uuid) THEN
    INSERT INTO auth.users (
      id,
      instance_id,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      role,
      aud
    ) VALUES (
      admin_uuid,
      '00000000-0000-0000-0000-000000000000',
      auth_user_email,
      crypt(temp_password, gen_salt('bf')),
      NOW(),
      jsonb_build_object('provider', 'email', 'providers', ARRAY['email'], 'admin_id', admin_uuid::text, 'is_admin', true),
      jsonb_build_object('username', admin_username, 'is_admin', true),
      NOW(),
      NOW(),
      'authenticated',
      'authenticated'
    );
    
    INSERT INTO auth.identities (
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      admin_uuid::text,
      admin_uuid,
      jsonb_build_object('sub', admin_uuid::text, 'email', auth_user_email, 'email_verified', true),
      'email',
      NOW(),
      NOW(),
      NOW()
    );
  END IF;
END;
$$;

-- Add comments to document the fix
COMMENT ON FUNCTION register_new_admin IS 'Register new admin with explicit email column qualification to avoid ambiguity with user_profiles.email';
COMMENT ON FUNCTION update_admin_profile IS 'Update admin profile with explicit email column qualification to avoid ambiguity';
COMMENT ON FUNCTION create_auth_user_for_admin IS 'Create auth user for admin with renamed email variable to avoid column name conflicts';
