/*
  # Update Contributor Earnings Range to RM1 - RM100

  1. Changes
    - Update submit_prompt function to reflect RM1-RM100 range
    - Add validation to ensure earnings are within RM1-RM100 range
    - Update default earnings to RM10 (mid-range default)
    - Admin can set any amount between RM1-RM100 when reviewing

  2. Notes
    - Admin has full control over earnings amount per prompt
    - Range allows flexibility based on prompt quality/complexity
*/

-- Update submit_prompt function message
CREATE OR REPLACE FUNCTION submit_prompt(
  p_title text,
  p_description text,
  p_category text,
  p_prompt_text text,
  p_image_url text DEFAULT NULL,
  p_tags text[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_submission_id uuid;
  v_has_contributor_role boolean;
  v_is_paid boolean;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Check if user has paid membership
  v_is_paid := is_paid_member(v_user_id);
  
  IF NOT v_is_paid THEN
    RETURN jsonb_build_object('success', false, 'error', 'You must have a paid membership to submit prompts');
  END IF;

  -- Check if user has contributor role
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = v_user_id
    AND role = 'contributor'
    AND is_active = true
  ) INTO v_has_contributor_role;

  IF NOT v_has_contributor_role THEN
    RETURN jsonb_build_object('success', false, 'error', 'You must be an approved contributor to submit prompts');
  END IF;

  -- Create submission with default RM10
  INSERT INTO contributor_submissions (
    contributor_id,
    title,
    description,
    category,
    prompt_text,
    image_url,
    tags,
    status,
    earnings_amount
  ) VALUES (
    v_user_id,
    p_title,
    p_description,
    p_category,
    p_prompt_text,
    p_image_url,
    p_tags,
    'pending',
    10.00
  )
  RETURNING id INTO v_submission_id;

  -- Update contributor profile stats
  UPDATE contributor_profiles
  SET 
    total_submissions = total_submissions + 1,
    pending_submissions = pending_submissions + 1,
    updated_at = now()
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'submission_id', v_submission_id,
    'message', 'Prompt submitted successfully. You will earn RM1 - RM100 based on admin review.'
  );
END;
$$;

-- Add check constraint to ensure earnings are within RM1-RM100 range
ALTER TABLE contributor_submissions 
DROP CONSTRAINT IF EXISTS contributor_submissions_earnings_range;

ALTER TABLE contributor_submissions
ADD CONSTRAINT contributor_submissions_earnings_range 
CHECK (earnings_amount >= 1.00 AND earnings_amount <= 100.00);

-- Update admin_review_submission to validate range
CREATE OR REPLACE FUNCTION admin_review_submission(
  p_submission_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_earnings_amount numeric DEFAULT 10.00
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
  v_admin_id := auth.uid();
  
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_id = v_admin_id
    AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin authentication required');
  END IF;

  -- Validate earnings range
  IF p_earnings_amount < 1.00 OR p_earnings_amount > 100.00 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Earnings amount must be between RM1.00 and RM100.00');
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
    reviewed_by = v_admin_id,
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
      description,
      category,
      prompt_text,
      image_url,
      tags,
      user_id,
      is_premium,
      created_at
    ) VALUES (
      v_submission.title,
      v_submission.description,
      v_submission.category,
      v_submission.prompt_text,
      v_submission.image_url,
      v_submission.tags,
      v_submission.contributor_id,
      false,
      now()
    );

    -- Add earnings to contributor (amount set by admin, RM1-RM100)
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
