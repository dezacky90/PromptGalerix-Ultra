/*
  # Create Affiliate Application Function

  1. Function
    - `apply_for_affiliate_role` - Allows users to apply to become an affiliate
    - Validates user membership (must be a paid member)
    - Checks for existing applications
    - Creates new application with status 'pending'
    - Returns success/error response

  2. Security
    - Function is SECURITY DEFINER to bypass RLS temporarily
    - Validates authenticated user
    - Prevents duplicate applications
*/

CREATE OR REPLACE FUNCTION apply_for_affiliate_role(
  p_reason text,
  p_website text DEFAULT NULL,
  p_social_media jsonb DEFAULT '{}'::jsonb,
  p_audience_size text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_subscription_tier text;
  v_existing_application_id uuid;
  v_existing_role boolean;
BEGIN
  -- Get the current user ID
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not authenticated');
  END IF;

  -- Check if user already has affiliate role
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = v_user_id
    AND role = 'affiliate'
    AND is_active = true
  ) INTO v_existing_role;

  IF v_existing_role THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are already an affiliate');
  END IF;

  -- Check if user already has a pending or approved application
  SELECT id INTO v_existing_application_id
  FROM role_applications
  WHERE user_id = v_user_id
  AND requested_role = 'affiliate'
  AND application_status IN ('pending', 'approved')
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_existing_application_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'You already have a pending or approved application');
  END IF;

  -- Check if user has a paid membership
  SELECT mt.tier_name INTO v_subscription_tier
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = v_user_id
  AND us.status = 'active'
  AND mt.tier_name != 'Free'
  LIMIT 1;

  IF v_subscription_tier IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'You must be a paid member to apply as an affiliate');
  END IF;

  -- Create the application
  INSERT INTO role_applications (
    user_id,
    requested_role,
    application_status,
    justification,
    portfolio_url,
    social_proof
  ) VALUES (
    v_user_id,
    'affiliate',
    'pending',
    p_reason,
    p_website,
    jsonb_build_object(
      'social_media', p_social_media,
      'audience_size', p_audience_size
    )
  );

  RETURN jsonb_build_object('success', true, 'message', 'Application submitted successfully');
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
