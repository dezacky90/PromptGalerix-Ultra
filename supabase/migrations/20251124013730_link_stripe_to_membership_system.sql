/*
  # Link Stripe Integration to Membership System

  1. New Tables
    - `stripe_price_to_tier` - Maps Stripe price IDs to membership tiers
    - Links Stripe products with internal membership tiers

  2. New Functions
    - `sync_subscription_to_membership` - Updates user_subscriptions from Stripe data
    - Triggered when Stripe subscription changes
    - Updates membership tier based on Stripe subscription

  3. Changes
    - Add Stripe price ID to membership tiers mapping
    - Auto-update user tier when Stripe subscription changes

  4. Security
    - Only service role can sync subscriptions
    - RLS policies ensure data integrity
*/

-- Create mapping table for Stripe prices to membership tiers
CREATE TABLE IF NOT EXISTS stripe_price_to_tier (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_price_id text UNIQUE NOT NULL,
  tier_id uuid NOT NULL REFERENCES membership_tiers(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE stripe_price_to_tier ENABLE ROW LEVEL SECURITY;

-- Anyone can read price mappings
CREATE POLICY "Anyone can view price to tier mappings"
  ON stripe_price_to_tier
  FOR SELECT
  USING (true);

-- Only service role can manage mappings
CREATE POLICY "Service role can manage price mappings"
  ON stripe_price_to_tier
  FOR ALL
  USING (auth.role() = 'service_role');

-- Function to sync Stripe subscription to membership
CREATE OR REPLACE FUNCTION sync_subscription_to_membership(
  p_customer_id text,
  p_price_id text,
  p_status text,
  p_current_period_end bigint
)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id uuid;
  v_tier_id uuid;
  v_subscription_ends_at timestamptz;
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

-- Grant execute to service role
GRANT EXECUTE ON FUNCTION sync_subscription_to_membership(text, text, text, bigint) TO service_role;

-- Add comment
COMMENT ON FUNCTION sync_subscription_to_membership IS 'Syncs Stripe subscription data to user_subscriptions table. Called by stripe-webhook edge function.';
