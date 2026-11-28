/*
  # Fix Admin Review Functions to Use Session Token
  
  1. Changes
    - Update admin_review_application to accept session token parameter
    - Update admin_review_submission to accept session token parameter
    - Validate admin sessions using token instead of auth.uid()
    - Properly authenticate admin users from admin_sessions table
  
  2. Security
    - Maintains secure admin-only access via session validation
    - Validates session expiration
    - Prevents unauthorized access
*/

-- Fix admin_review_application function to accept session token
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

-- Fix admin_review_submission function to accept session token
CREATE OR REPLACE FUNCTION admin_review_submission(
  p_submission_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_earnings_amount numeric DEFAULT 10.00,
  p_session_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_submission contributor_submissions%ROWTYPE;
  v_old_status text;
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

  -- Get submission
  SELECT * INTO v_submission
  FROM contributor_submissions
  WHERE id = p_submission_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission not found');
  END IF;

  v_old_status := v_submission.status;

  -- Update submission
  UPDATE contributor_submissions
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    reviewed_by = v_submission.contributor_id,
    reviewed_at = now(),
    earnings_amount = p_earnings_amount,
    updated_at = now()
  WHERE id = p_submission_id;

  -- Update contributor profile stats
  IF p_status = 'approved' AND v_old_status = 'pending' THEN
    UPDATE contributor_profiles
    SET 
      pending_submissions = pending_submissions - 1,
      approved_submissions = approved_submissions + 1,
      updated_at = now()
    WHERE user_id = v_submission.contributor_id;
  ELSIF p_status = 'rejected' AND v_old_status = 'pending' THEN
    UPDATE contributor_profiles
    SET 
      pending_submissions = pending_submissions - 1,
      rejected_submissions = rejected_submissions + 1,
      updated_at = now()
    WHERE user_id = v_submission.contributor_id;
  ELSIF p_status = 'published' AND v_old_status = 'approved' THEN
    -- Add to main prompts table
    INSERT INTO prompts (
      title,
      content,
      category,
      image_url,
      tags,
      user_id,
      created_at
    ) VALUES (
      v_submission.title,
      v_submission.prompt_text,
      v_submission.category,
      v_submission.image_url,
      v_submission.tags,
      v_submission.contributor_id,
      now()
    );

    -- Add earnings to contributor
    UPDATE contributor_profiles
    SET 
      pending_earnings = pending_earnings + p_earnings_amount,
      updated_at = now()
    WHERE user_id = v_submission.contributor_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Submission reviewed successfully'
  );
END;
$$;