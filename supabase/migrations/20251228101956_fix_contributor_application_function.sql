/*
  # Fix Contributor Application Function Column Names
  
  1. Changes
    - Update apply_for_contributor_role function to use correct column names:
      - `role_type` → `requested_role`
      - `status` → `application_status`
    - Update admin_review_application function to use correct column names
    
  2. Notes
    - The role_applications table uses `requested_role` and `application_status`
    - Functions were using incorrect column names causing submission failures
*/

-- Fix apply_for_contributor_role function
CREATE OR REPLACE FUNCTION apply_for_contributor_role(
  p_bio text,
  p_portfolio_url text DEFAULT NULL,
  p_specialization text[] DEFAULT '{}',
  p_social_links jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_application_id uuid;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Check if already has pending or approved application
  IF EXISTS (
    SELECT 1 FROM role_applications
    WHERE user_id = v_user_id
    AND requested_role = 'contributor'
    AND application_status IN ('pending', 'approved')
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You already have a pending or approved application');
  END IF;

  -- Create application using correct column names
  INSERT INTO role_applications (
    user_id,
    requested_role,
    application_status,
    justification,
    portfolio_url,
    social_proof
  ) VALUES (
    v_user_id,
    'contributor',
    'pending',
    p_bio,
    p_portfolio_url,
    jsonb_build_object(
      'specialization', p_specialization,
      'social_links', p_social_links
    )
  )
  RETURNING id INTO v_application_id;

  RETURN jsonb_build_object(
    'success', true,
    'application_id', v_application_id,
    'message', 'Application submitted successfully'
  );
END;
$$;

-- Fix admin_review_application function
CREATE OR REPLACE FUNCTION admin_review_application(
  p_application_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL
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
  v_admin_id := auth.uid();
  
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_id = v_admin_id
    AND expires_at > now()
  ) THEN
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
    INSERT INTO user_roles (user_id, role, is_active)
    VALUES (v_application.user_id, v_application.requested_role, true)
    ON CONFLICT (user_id, role) DO UPDATE
    SET is_active = true, updated_at = now();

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
        is_active
      ) VALUES (
        v_application.user_id,
        v_application.justification,
        v_application.portfolio_url,
        v_specialization,
        COALESCE(v_application.social_proof->'social_links', '{}'::jsonb),
        true
      )
      ON CONFLICT (user_id) DO UPDATE
      SET 
        bio = EXCLUDED.bio,
        portfolio_url = EXCLUDED.portfolio_url,
        specialization = EXCLUDED.specialization,
        social_links = EXCLUDED.social_links,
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