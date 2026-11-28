/*
  # Fix submit_prompt to Handle Missing Contributor Profiles

  1. Changes
    - Update submit_prompt function to create contributor_profiles if it doesn't exist
    - Use INSERT...ON CONFLICT DO UPDATE pattern (upsert)
    - Ensures no errors when contributors submit without existing profile
  
  2. Security
    - Maintains existing security checks
    - No RLS policy changes needed
*/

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

  -- Update or create contributor profile stats
  INSERT INTO contributor_profiles (
    user_id,
    total_submissions,
    pending_submissions,
    approved_submissions,
    rejected_submissions,
    total_earnings,
    pending_earnings,
    paid_earnings,
    is_active
  ) VALUES (
    v_user_id,
    1,
    1,
    0,
    0,
    0,
    0,
    0,
    true
  )
  ON CONFLICT (user_id) DO UPDATE
  SET 
    total_submissions = contributor_profiles.total_submissions + 1,
    pending_submissions = contributor_profiles.pending_submissions + 1,
    updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'submission_id', v_submission_id,
    'message', 'Prompt submitted successfully. You will earn RM1 - RM100 based on admin review.'
  );
END;
$$;
