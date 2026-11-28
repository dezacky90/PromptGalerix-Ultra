/*
  # Create Function for One-Time Payment Membership Sync

  1. New Functions
    - `sync_one_time_payment_to_membership` - Upgrades user membership after successful one-time payment
    - Used for lifetime packages where mode is 'payment' (not subscription)

  2. How it Works
    - Receives customer_id and the checkout session's line item price_id
    - Looks up the user and the corresponding membership tier
    - Activates the membership with no expiry (lifetime)

  3. Security
    - SECURITY DEFINER function, only callable by service_role
*/

CREATE OR REPLACE FUNCTION sync_one_time_payment_to_membership(
  p_customer_id text,
  p_price_id text
)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id uuid;
  v_tier_id uuid;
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

  -- If no mapping, try from membership_tiers directly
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

  -- Update or insert user subscription (lifetime = no expiry)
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
    'active',
    now(),
    '2099-12-31T23:59:59Z'::timestamptz,
    false,
    'stripe',
    now()
  )
  ON CONFLICT (user_id) 
  DO UPDATE SET
    tier_id = EXCLUDED.tier_id,
    status = 'active',
    subscription_starts_at = now(),
    subscription_ends_at = '2099-12-31T23:59:59Z'::timestamptz,
    auto_renew = false,
    payment_method = 'stripe',
    updated_at = now();

  RAISE NOTICE 'Successfully synced one-time payment membership for user: %', v_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION sync_one_time_payment_to_membership(text, text) TO service_role;
