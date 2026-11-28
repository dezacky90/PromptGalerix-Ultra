/*
  # Fix Contributor Earnings Tracking

  1. Changes
    - Update contributor_profiles when submission is marked as paid
    - Track pending_earnings and paid_earnings properly
    - Add trigger to auto-update earnings fields

  2. Important Notes
    - pending_earnings = approved submissions with payment_status='pending'
    - paid_earnings = approved submissions with payment_status='paid'
    - total_earnings = pending_earnings + paid_earnings
*/

-- Update admin_mark_submission_paid to also update contributor_profiles
CREATE OR REPLACE FUNCTION admin_mark_submission_paid(
  p_submission_id UUID,
  p_session_token TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_contributor_id UUID;
  v_earning_amount DECIMAL;
  v_result JSON;
BEGIN
  -- Verify admin session (using token column)
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Get submission details
  SELECT contributor_id, earning_amount 
  INTO v_contributor_id, v_earning_amount
  FROM contributor_submissions
  WHERE id = p_submission_id
    AND status IN ('approved', 'published');

  IF v_contributor_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Submission not found or not approved'
    );
  END IF;

  -- Update payment status
  UPDATE contributor_submissions
  SET 
    payment_status = 'paid',
    paid_at = NOW()
  WHERE id = p_submission_id;

  -- Update contributor earnings
  -- Move from pending to paid
  UPDATE contributor_profiles
  SET 
    pending_earnings = pending_earnings - v_earning_amount,
    paid_earnings = paid_earnings + v_earning_amount
  WHERE user_id = v_contributor_id;

  v_result := json_build_object(
    'success', true,
    'message', 'Payment status updated successfully'
  );

  RETURN v_result;
END;
$$;

-- Update admin_review_submission to properly set earnings
CREATE OR REPLACE FUNCTION admin_review_submission(
  p_submission_id UUID,
  p_status TEXT,
  p_admin_feedback TEXT DEFAULT NULL,
  p_session_token TEXT DEFAULT NULL,
  p_earning_amount DECIMAL DEFAULT 0.00
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_contributor_id UUID;
  v_submission contributor_submissions%ROWTYPE;
  v_result JSON;
BEGIN
  -- Verify admin session (using token column)
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Validate status
  IF p_status NOT IN ('approved', 'rejected', 'published') THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid status. Must be approved, rejected, or published'
    );
  END IF;

  -- Validate earning amount
  IF p_status = 'approved' AND (p_earning_amount < 1.00 OR p_earning_amount > 100.00) THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Earning amount must be between RM1 and RM100'
    );
  END IF;

  -- Get submission details
  SELECT * INTO v_submission
  FROM contributor_submissions
  WHERE id = p_submission_id;

  IF v_submission.id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Submission not found'
    );
  END IF;

  -- Update submission
  UPDATE contributor_submissions
  SET 
    status = p_status,
    admin_notes = p_admin_feedback,
    reviewed_by = v_admin_id,
    reviewed_at = NOW(),
    earning_amount = CASE WHEN p_status IN ('approved', 'published') THEN p_earning_amount ELSE 0 END,
    admin_reviewed = true,
    payment_status = 'pending'
  WHERE id = p_submission_id;

  -- If approved/published, create the prompt in main gallery and update earnings
  IF p_status IN ('approved', 'published') THEN
    INSERT INTO prompts (
      title,
      content,
      category,
      tags,
      image_url,
      created_by,
      user_id,
      is_public,
      is_locked
    ) VALUES (
      v_submission.title,
      v_submission.prompt_text,
      v_submission.category,
      v_submission.tags,
      v_submission.image_url,
      'Contributor',
      v_submission.contributor_id,
      true,
      false
    );

    -- Update contributor pending earnings
    UPDATE contributor_profiles
    SET 
      total_earnings = total_earnings + p_earning_amount,
      pending_earnings = pending_earnings + p_earning_amount
    WHERE user_id = v_submission.contributor_id;
  END IF;

  v_result := json_build_object(
    'success', true,
    'message', 'Submission reviewed successfully'
  );

  RETURN v_result;
END;
$$;