/*
  # Fix is_paid_member to Support Lifetime Memberships

  1. Changes
    - Update is_paid_member to handle lifetime (one-time payment) memberships
    - For stripe_payment_mode = 'payment', ignore expiry date (lifetime)
    - For stripe_payment_mode = 'subscription', check expiry date
    - Always exclude 'Free' tier
  
  2. Logic
    - Lifetime members have subscription_ends_at = NULL
    - They should still be considered paid members
    - Subscription members need valid end date > now()
*/

CREATE OR REPLACE FUNCTION is_paid_member(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_paid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM user_subscriptions us
    JOIN membership_tiers mt ON us.tier_id = mt.id
    WHERE us.user_id = p_user_id
    AND us.status = 'active'
    AND mt.name != 'Free'
    AND (
      -- Lifetime/one-time payment (no expiry)
      mt.stripe_payment_mode = 'payment'
      OR 
      -- Subscription with valid end date
      (mt.stripe_payment_mode = 'subscription' AND us.subscription_ends_at > now())
    )
    ORDER BY us.created_at DESC
    LIMIT 1
  ) INTO v_is_paid;

  RETURN COALESCE(v_is_paid, false);
END;
$$;
