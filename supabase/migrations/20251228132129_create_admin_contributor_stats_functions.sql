/*
  # Create Admin Contributor Stats Functions

  1. New Functions
    - admin_get_contributor_stats: Get all stats for contributor monitor
    - admin_get_submissions: Get all submissions with filters
    - admin_get_applications: Get all applications with filters

  2. Security
    - All functions use SECURITY DEFINER to bypass RLS
    - Verify admin session token before returning data
    - Only admins with valid sessions can access
*/

-- Function to get contributor stats
CREATE OR REPLACE FUNCTION admin_get_contributor_stats(
  p_session_token text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_total_contributors int;
  v_total_submissions int;
  v_pending_review int;
  v_total_earnings numeric;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();
  
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Get stats
  SELECT COUNT(*) INTO v_total_contributors
  FROM user_roles
  WHERE role = 'contributor' AND is_active = true;

  SELECT COUNT(*) INTO v_total_submissions
  FROM contributor_submissions;

  SELECT COUNT(*) INTO v_pending_review
  FROM contributor_submissions
  WHERE status = 'pending';

  SELECT COALESCE(SUM(pending_earnings + paid_earnings), 0) INTO v_total_earnings
  FROM contributor_profiles;

  RETURN jsonb_build_object(
    'success', true,
    'data', jsonb_build_object(
      'totalContributors', v_total_contributors,
      'totalSubmissions', v_total_submissions,
      'pendingReview', v_pending_review,
      'totalEarnings', v_total_earnings
    )
  );
END;
$$;

-- Function to get submissions
CREATE OR REPLACE FUNCTION admin_get_submissions(
  p_session_token text,
  p_status_filter text DEFAULT 'all'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_submissions jsonb;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();
  
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Get submissions with contributor info
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', cs.id,
      'contributor_id', cs.contributor_id,
      'title', cs.title,
      'description', cs.description,
      'prompt_text', cs.prompt_text,
      'category', cs.category,
      'image_url', cs.image_url,
      'tags', cs.tags,
      'status', cs.status,
      'earnings_amount', cs.earnings_amount,
      'admin_notes', cs.admin_notes,
      'created_at', cs.created_at,
      'contributor_email', up.email
    )
    ORDER BY cs.created_at DESC
  ) INTO v_submissions
  FROM contributor_submissions cs
  LEFT JOIN user_profiles up ON up.id = cs.contributor_id
  WHERE 
    CASE 
      WHEN p_status_filter = 'all' THEN true
      ELSE cs.status = p_status_filter
    END;

  RETURN jsonb_build_object(
    'success', true,
    'data', COALESCE(v_submissions, '[]'::jsonb)
  );
END;
$$;

-- Function to get applications
CREATE OR REPLACE FUNCTION admin_get_applications(
  p_session_token text,
  p_status_filter text DEFAULT 'all'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_applications jsonb;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();
  
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Get applications with user info
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', ra.id,
      'user_id', ra.user_id,
      'requested_role', ra.requested_role,
      'application_status', ra.application_status,
      'justification', ra.justification,
      'portfolio_url', ra.portfolio_url,
      'created_at', ra.created_at,
      'user_email', up.email
    )
    ORDER BY ra.created_at DESC
  ) INTO v_applications
  FROM role_applications ra
  LEFT JOIN user_profiles up ON up.id = ra.user_id
  WHERE 
    ra.requested_role = 'contributor'
    AND CASE 
      WHEN p_status_filter = 'all' THEN true
      ELSE ra.application_status = p_status_filter
    END;

  RETURN jsonb_build_object(
    'success', true,
    'data', COALESCE(v_applications, '[]'::jsonb)
  );
END;
$$;
