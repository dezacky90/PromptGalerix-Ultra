/*
  # Fix is_paid_member Function Column Name

  1. Changes
    - Fix is_paid_member function to use correct column name
    - Change us.end_date to us.subscription_ends_at
    - This fixes the "column us.end_" error when submitting prompts
  
  2. Security
    - No security changes
    - Function behavior remains the same
*/

CREATE OR REPLACE FUNCTION is_paid_member(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier_name text;
BEGIN
  SELECT mt.name INTO v_tier_name
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
  AND us.status = 'active'
  AND us.subscription_ends_at > now()
  ORDER BY us.created_at DESC
  LIMIT 1;

  -- Return true if tier is not 'Free' or null
  RETURN COALESCE(v_tier_name != 'Free', false);
END;
$$;
