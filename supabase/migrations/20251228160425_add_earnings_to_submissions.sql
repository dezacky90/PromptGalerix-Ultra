/*
  # Add Earnings System to Contributor Submissions

  1. Changes
    - Add `earning_amount` field to `contributor_submissions` table to store RM amount
    - Add `payment_status` field to track if contributor has been paid
    - Add `paid_at` timestamp for payment tracking
    - Update admin review function to accept and set earning amount
    - Create function to mark submissions as paid

  2. Security
    - Only admins can update payment status
    - Contributors can view their own earnings
*/

-- Add earnings fields to contributor_submissions
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'contributor_submissions' AND column_name = 'earning_amount'
  ) THEN
    ALTER TABLE contributor_submissions 
    ADD COLUMN earning_amount DECIMAL(10,2) DEFAULT 0.00;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'contributor_submissions' AND column_name = 'payment_status'
  ) THEN
    ALTER TABLE contributor_submissions 
    ADD COLUMN payment_status TEXT DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'contributor_submissions' AND column_name = 'paid_at'
  ) THEN
    ALTER TABLE contributor_submissions 
    ADD COLUMN paid_at TIMESTAMPTZ;
  END IF;
END $$;

-- Update admin review submission function to accept earning amount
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
  v_prompt_id UUID;
  v_result JSON;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE session_token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Validate status
  IF p_status NOT IN ('approved', 'rejected') THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid status. Must be approved or rejected'
    );
  END IF;

  -- Get submission details
  SELECT user_id, prompt_id INTO v_contributor_id, v_prompt_id
  FROM contributor_submissions
  WHERE id = p_submission_id;

  IF v_contributor_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Submission not found'
    );
  END IF;

  -- Update submission with status, feedback, and earning amount
  UPDATE contributor_submissions
  SET 
    status = p_status,
    admin_feedback = p_admin_feedback,
    reviewed_by = v_admin_id,
    reviewed_at = NOW(),
    earning_amount = CASE WHEN p_status = 'approved' THEN p_earning_amount ELSE 0 END
  WHERE id = p_submission_id;

  -- If approved, publish the prompt and update contributor earnings
  IF p_status = 'approved' THEN
    -- Publish the prompt
    UPDATE prompts
    SET is_locked = false
    WHERE id = v_prompt_id;

    -- Update contributor total earnings
    UPDATE contributor_profiles
    SET total_earnings = total_earnings + p_earning_amount
    WHERE user_id = v_contributor_id;
  END IF;

  v_result := json_build_object(
    'success', true,
    'message', 'Submission reviewed successfully'
  );

  RETURN v_result;
END;
$$;

-- Create function to mark submission as paid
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
  v_result JSON;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE session_token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Update payment status
  UPDATE contributor_submissions
  SET 
    payment_status = 'paid',
    paid_at = NOW()
  WHERE id = p_submission_id
    AND status = 'approved';

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Submission not found or not approved'
    );
  END IF;

  v_result := json_build_object(
    'success', true,
    'message', 'Payment status updated successfully'
  );

  RETURN v_result;
END;
$$;