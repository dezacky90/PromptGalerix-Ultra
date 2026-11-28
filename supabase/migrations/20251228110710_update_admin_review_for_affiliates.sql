/*
  # Update Admin Review Application for Affiliates

  1. Changes
    - Add affiliate profile creation when affiliate application is approved
    - Create affiliate_profiles entry with proper data
    - Handle both contributor and affiliate applications
    
  2. Purpose
    - Ensures affiliate applications are properly processed
    - Creates affiliate profile upon approval
    - Maintains consistency with contributor application handling
*/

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

  -- Update application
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

    -- Create contributor profile if contributor application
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

    -- Create affiliate profile if affiliate application
    IF v_application.requested_role = 'affiliate' THEN
      INSERT INTO affiliate_profiles (
        user_id,
        commission_rate,
        total_referrals,
        total_earnings,
        is_active
      ) VALUES (
        v_application.user_id,
        20.00,
        0,
        0.00,
        true
      )
      ON CONFLICT (user_id) DO UPDATE
      SET 
        is_active = true,
        updated_at = now();
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Application reviewed successfully'
  );
END;
$$;
