/*
  # Admin Membership Management Functions
  
  1. New Functions
    - admin_update_user_subscription: Update existing subscription
    - admin_create_user_subscription: Create new subscription
    - admin_get_user_subscription: Get current subscription
  
  2. Security
    - Functions use SECURITY DEFINER to bypass RLS
    - Admin validation using admin_sessions table
    - Validates session token and expiry
  
  3. Purpose
    - Allow admins to manage user subscriptions without auth.uid()
    - Secure admin operations with session validation
*/

-- Function to validate admin session token
CREATE OR REPLACE FUNCTION validate_admin_session(p_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  -- Check if session exists and is valid
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_token
  AND expires_at > now();
  
  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;
  
  RETURN v_admin_id;
END;
$$;

-- Function to get user's current subscription
CREATE OR REPLACE FUNCTION admin_get_user_subscription(
  p_admin_token text,
  p_user_id uuid
)
RETURNS TABLE (
  subscription_id uuid,
  tier_id uuid,
  tier_name text,
  status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  -- Validate admin session
  v_admin_id := validate_admin_session(p_admin_token);
  
  -- Return subscription info
  RETURN QUERY
  SELECT 
    us.id,
    us.tier_id,
    mt.name,
    us.status
  FROM user_subscriptions us
  JOIN membership_tiers mt ON mt.id = us.tier_id
  WHERE us.user_id = p_user_id;
END;
$$;

-- Function to update user subscription
CREATE OR REPLACE FUNCTION admin_update_user_subscription(
  p_admin_token text,
  p_subscription_id uuid,
  p_new_tier_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_result json;
BEGIN
  -- Validate admin session
  v_admin_id := validate_admin_session(p_admin_token);
  
  -- Update subscription
  UPDATE user_subscriptions
  SET 
    tier_id = p_new_tier_id,
    updated_at = now()
  WHERE id = p_subscription_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Subscription not found';
  END IF;
  
  -- Return success
  v_result := json_build_object(
    'success', true,
    'message', 'Subscription updated successfully'
  );
  
  RETURN v_result;
END;
$$;

-- Function to create user subscription
CREATE OR REPLACE FUNCTION admin_create_user_subscription(
  p_admin_token text,
  p_user_id uuid,
  p_tier_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_result json;
  v_subscription_id uuid;
BEGIN
  -- Validate admin session
  v_admin_id := validate_admin_session(p_admin_token);
  
  -- Create subscription
  INSERT INTO user_subscriptions (
    user_id,
    tier_id,
    status,
    subscription_starts_at,
    auto_renew,
    created_at,
    updated_at
  )
  VALUES (
    p_user_id,
    p_tier_id,
    'active',
    now(),
    true,
    now(),
    now()
  )
  RETURNING id INTO v_subscription_id;
  
  -- Return success
  v_result := json_build_object(
    'success', true,
    'message', 'Subscription created successfully',
    'subscription_id', v_subscription_id
  );
  
  RETURN v_result;
END;
$$;

-- Function to update or create user subscription (upsert)
CREATE OR REPLACE FUNCTION admin_upsert_user_subscription(
  p_admin_token text,
  p_user_id uuid,
  p_tier_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_subscription_id uuid;
  v_result json;
BEGIN
  -- Validate admin session
  v_admin_id := validate_admin_session(p_admin_token);
  
  -- Check if subscription exists
  SELECT id INTO v_subscription_id
  FROM user_subscriptions
  WHERE user_id = p_user_id;
  
  IF v_subscription_id IS NOT NULL THEN
    -- Update existing subscription
    UPDATE user_subscriptions
    SET 
      tier_id = p_tier_id,
      updated_at = now()
    WHERE id = v_subscription_id;
    
    v_result := json_build_object(
      'success', true,
      'message', 'Subscription updated successfully',
      'action', 'updated',
      'subscription_id', v_subscription_id
    );
  ELSE
    -- Create new subscription
    INSERT INTO user_subscriptions (
      user_id,
      tier_id,
      status,
      subscription_starts_at,
      auto_renew,
      created_at,
      updated_at
    )
    VALUES (
      p_user_id,
      p_tier_id,
      'active',
      now(),
      true,
      now(),
      now()
    )
    RETURNING id INTO v_subscription_id;
    
    v_result := json_build_object(
      'success', true,
      'message', 'Subscription created successfully',
      'action', 'created',
      'subscription_id', v_subscription_id
    );
  END IF;
  
  RETURN v_result;
END;
$$;
