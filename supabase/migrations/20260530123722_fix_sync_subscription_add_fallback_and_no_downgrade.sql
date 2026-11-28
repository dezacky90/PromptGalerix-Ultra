/*
  # Add fallback tier lookup to sync_subscription_to_membership

  1. Changes
    - If `stripe_price_to_tier` has no mapping, falls back to checking `membership_tiers.stripe_price_id`
    - This ensures subscriptions still get synced even if the mapping table is incomplete

  2. Notes
    - This matches the fallback logic already present in `sync_one_time_payment_to_membership`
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

  -- Fallback: check membership_tiers directly
  IF v_tier_id IS NULL THEN
    SELECT id INTO v_tier_id
    FROM membership_tiers
    WHERE stripe_price_id = p_price_id
    LIMIT 1;
  END IF;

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

  -- If user already has a subscription and new status is active, check priority
  IF v_current_tier_id IS NOT NULL AND p_status = 'active' THEN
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

    -- Don't downgrade active users
    IF v_new_tier_priority < v_current_tier_priority THEN
      UPDATE user_subscriptions
      SET subscription_ends_at = v_subscription_ends_at,
          auto_renew = true,
          payment_method = 'stripe',
          updated_at = now()
      WHERE user_id = v_user_id;
      RAISE NOTICE 'Kept higher tier for user: %', v_user_id;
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
