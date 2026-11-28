/*
  # Add Official Badge to Contributors
  
  1. Changes
    - Add is_official column to contributor_profiles
    - Add is_official column to user_profiles
    - Update admin_review_application to set is_official = true when approving
  
  2. Purpose
    - Official badge distinguishes verified/approved contributors
    - Shows trust and credibility to users
    - Displays in contributor profiles and submissions
*/

-- Add is_official to contributor_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'contributor_profiles' AND column_name = 'is_official'
  ) THEN
    ALTER TABLE contributor_profiles ADD COLUMN is_official boolean DEFAULT true;
  END IF;
END $$;

-- Add is_official to user_profiles for general use
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'is_official'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN is_official boolean DEFAULT false;
  END IF;
END $$;

-- Update admin_review_application to set is_official badge
CREATE OR REPLACE FUNCTION admin_review_application(
  p_application_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_session_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_application role_applications%ROWTYPE;
  v_specialization text[];
BEGIN
  -- Validate admin session using token
  IF p_session_token IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session token required');
  END IF;

  -- Get admin_id from session token
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();
  
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin authentication required');
  END IF;

  -- Get application
  SELECT * INTO v_application
  FROM role_applications
  WHERE id = p_application_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Application not found');
  END IF;

  -- Update application using correct column names
  UPDATE role_applications
  SET 
    application_status = p_status,
    review_notes = p_admin_notes,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    updated_at = now()
  WHERE id = p_application_id;

  -- If approved, grant role and create profile
  IF p_status = 'approved' THEN
    -- Add role
    INSERT INTO user_roles (user_id, role, is_active, assigned_by)
    VALUES (v_application.user_id, v_application.requested_role, true, v_admin_id)
    ON CONFLICT (user_id, role) DO UPDATE
    SET is_active = true, assigned_by = v_admin_id, updated_at = now();

    -- Mark user as official in user_profiles
    UPDATE user_profiles
    SET is_official = true, updated_at = now()
    WHERE id = v_application.user_id;

    -- Create contributor profile if doesn't exist
    IF v_application.requested_role = 'contributor' THEN
      -- Extract specialization from social_proof jsonb
      SELECT COALESCE(
        (SELECT array_agg(value::text) 
         FROM jsonb_array_elements_text(v_application.social_proof->'specialization')), 
        '{}'
      ) INTO v_specialization;

      INSERT INTO contributor_profiles (
        user_id,
        bio,
        portfolio_url,
        specialization,
        social_links,
        is_active,
        is_official
      ) VALUES (
        v_application.user_id,
        v_application.justification,
        v_application.portfolio_url,
        v_specialization,
        COALESCE(v_application.social_proof->'social_links', '{}'::jsonb),
        true,
        true
      )
      ON CONFLICT (user_id) DO UPDATE
      SET 
        bio = EXCLUDED.bio,
        portfolio_url = EXCLUDED.portfolio_url,
        specialization = EXCLUDED.specialization,
        social_links = EXCLUDED.social_links,
        is_active = true,
        is_official = true,
        updated_at = now();
    END IF;

    -- Create affiliate profile if requested role is affiliate
    IF v_application.requested_role = 'affiliate' THEN
      INSERT INTO affiliate_profiles (user_id, is_active)
      VALUES (v_application.user_id, true)
      ON CONFLICT (user_id) DO UPDATE
      SET is_active = true, updated_at = now();
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Application reviewed successfully'
  );
END;
$$;