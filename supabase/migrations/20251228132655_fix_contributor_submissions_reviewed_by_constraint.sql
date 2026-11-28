/*
  # Fix contributor_submissions reviewed_by constraint

  1. Changes
    - Drop foreign key constraint on reviewed_by (was pointing to users table)
    - Make reviewed_by nullable to support both admin and user reviewers
    - Add admin_reviewed boolean flag to indicate if reviewed by admin
    
  2. Reasoning
    - Admins are in admin_users table, not auth.users
    - reviewed_by will store either admin_id or user_id
    - admin_reviewed flag helps distinguish reviewer type
*/

-- Drop the existing foreign key constraint
ALTER TABLE contributor_submissions 
DROP CONSTRAINT IF EXISTS contributor_submissions_reviewed_by_fkey;

-- Add admin_reviewed flag if not exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'contributor_submissions' 
    AND column_name = 'admin_reviewed'
  ) THEN
    ALTER TABLE contributor_submissions 
    ADD COLUMN admin_reviewed boolean DEFAULT false;
  END IF;
END $$;

-- Update the admin_review_submission function to set admin_reviewed flag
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

  -- Update submission with admin flag
  UPDATE contributor_submissions
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    admin_reviewed = true,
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
