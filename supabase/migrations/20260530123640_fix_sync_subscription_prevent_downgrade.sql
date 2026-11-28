/*
  # Fix sync_subscription_to_membership to prevent downgrades

  1. Changes
    - Updated `sync_subscription_to_membership` function to never downgrade users
    - If a user's current tier has higher priority (lifetime > yearly > basic > free), keep it
    - Only upgrade or maintain current tier
    - Added tier priority lookup using display_order from membership_tiers

  2. Security
    - Function remains SECURITY DEFINER with search_path set to public
    - No RLS changes needed (function bypasses RLS)

  3. Notes
    - This prevents admin-upgraded users from being accidentally downgraded by Stripe webhooks
    - Users manually set to Lifetime by admin will stay Lifetime even if Stripe says Basic
*/

CREATE OR REPLACE FUNCTION sync_subscription_to_membership(
  p_customer_id text,
  p_price_id text,
  p_status text,
  p_current_period_end bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_tier_id uuid;
  v_subscription_ends_at timestamptz;
  v_current_tier_id uuid;
  v_current_tier_priority int;
  v_new_tier_priority int;
BEGIN
  -- Get user_id from stripe_customers
  SELECT user_id INTO v_user_id
  FROM stripe_customers
  WHERE customer_id = p_customer_id
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE NOTICE 'No user found for customer_id: %', p_customer_id;
    RETURN;
  END IF;

  -- Get tier_id from price mapping
  SELECT tier_id INTO v_tier_id
  FROM stripe_price_to_tier
  WHERE stripe_price_id = p_price_id
  LIMIT 1;

  IF v_tier_id IS NULL THEN
    RAISE NOTICE 'No tier mapping found for price_id: %', p_price_id;
    RETURN;
  END IF;

  -- Convert Unix timestamp to timestamptz
  v_subscription_ends_at := to_timestamp(p_current_period_end);

  -- Check current subscription
  SELECT tier_id INTO v_current_tier_id
  FROM user_subscriptions
  WHERE user_id = v_user_id;

  -- If user already has a subscription, check if we should upgrade or keep current
  IF v_current_tier_id IS NOT NULL AND p_status = 'active' THEN
    -- Get priority of current tier (lower display_order = lower priority for free)
    -- We use a custom priority: free=0, basic=1, yearly=2, lifetime/premium=3, company=4
    SELECT CASE 
      WHEN slug = 'free' THEN 0
      WHEN slug = 'basic' THEN 1
      WHEN slug = 'yearly' THEN 2
      WHEN slug IN ('premium', 'lifetime') THEN 3
      WHEN slug = 'company' THEN 4
      ELSE 1
    END INTO v_current_tier_priority
    FROM membership_tiers WHERE id = v_current_tier_id;

    SELECT CASE 
      WHEN slug = 'free' THEN 0
      WHEN slug = 'basic' THEN 1
      WHEN slug = 'yearly' THEN 2
      WHEN slug IN ('premium', 'lifetime') THEN 3
      WHEN slug = 'company' THEN 4
      ELSE 1
    END INTO v_new_tier_priority
    FROM membership_tiers WHERE id = v_tier_id;

    -- Only downgrade if subscription is being canceled/expired
    IF v_new_tier_priority < v_current_tier_priority AND p_status = 'active' THEN
      -- Don't downgrade - just update the period end
      UPDATE user_subscriptions
      SET subscription_ends_at = v_subscription_ends_at,
          auto_renew = true,
          payment_method = 'stripe',
          updated_at = now()
      WHERE user_id = v_user_id;
      RAISE NOTICE 'Kept higher tier for user: %, current priority: %, new priority: %', v_user_id, v_current_tier_priority, v_new_tier_priority;
      RETURN;
    END IF;
  END IF;

  -- Update or insert user subscription
  INSERT INTO user_subscriptions (
    user_id,
    tier_id,
    status,
    subscription_starts_at,
    subscription_ends_at,
    auto_renew,
    payment_method,
    updated_at
  ) VALUES (
    v_user_id,
    v_tier_id,
    CASE 
      WHEN p_status = 'active' THEN 'active'
      WHEN p_status = 'canceled' THEN 'cancelled'
      WHEN p_status = 'past_due' THEN 'expired'
      ELSE 'expired'
    END,
    now(),
    v_subscription_ends_at,
    p_status = 'active',
    'stripe',
    now()
  )
  ON CONFLICT (user_id) 
  DO UPDATE SET
    tier_id = EXCLUDED.tier_id,
    status = EXCLUDED.status,
    subscription_ends_at = EXCLUDED.subscription_ends_at,
    auto_renew = EXCLUDED.auto_renew,
    payment_method = EXCLUDED.payment_method,
    updated_at = now();

  RAISE NOTICE 'Successfully synced subscription for user: %', v_user_id;
END;
$$;
