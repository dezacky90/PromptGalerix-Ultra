/*
  # Add Affiliate Commission Tracking System
  
  1. Functions
    - Function to track referral signups
    - Function to calculate and update commissions when subscriptions are created
    - Function to sync Stripe subscriptions with affiliate commissions
  
  2. Security
    - Functions are security definer for admin operations
*/

-- Function to track referral signup
CREATE OR REPLACE FUNCTION track_referral_signup(
  p_referral_code text,
  p_referred_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_referrer_id uuid;
BEGIN
  -- Find the referrer by referral code
  SELECT id INTO v_referrer_id
  FROM user_profiles
  WHERE referral_code = p_referral_code;
  
  IF v_referrer_id IS NULL THEN
    RETURN;
  END IF;
  
  -- Create or update referral record
  INSERT INTO affiliate_referrals (
    referrer_id,
    referred_user_id,
    referral_code,
    signup_completed,
    click_count
  )
  VALUES (
    v_referrer_id,
    p_referred_user_id,
    p_referral_code,
    true,
    1
  )
  ON CONFLICT (referrer_id, referred_user_id)
  DO UPDATE SET
    signup_completed = true,
    updated_at = now();
END;
$$;

-- Function to calculate commission when subscription is created
CREATE OR REPLACE FUNCTION calculate_affiliate_commission(
  p_referred_user_id uuid,
  p_subscription_amount numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_commission_rate numeric := 0.20; -- 20% commission
  v_commission_amount numeric;
BEGIN
  v_commission_amount := p_subscription_amount * v_commission_rate;
  
  -- Update referral record with commission
  UPDATE affiliate_referrals
  SET 
    subscription_created = true,
    commission_amount = v_commission_amount,
    status = 'completed',
    updated_at = now()
  WHERE referred_user_id = p_referred_user_id
    AND subscription_created = false;
END;
$$;

-- Function to sync Stripe subscription with affiliate commission
CREATE OR REPLACE FUNCTION sync_affiliate_commission_from_stripe(
  p_customer_id text,
  p_price_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_tier_price numeric;
BEGIN
  -- Get user_id from stripe customer
  SELECT user_id INTO v_user_id
  FROM stripe_customers
  WHERE customer_id = p_customer_id;
  
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;
  
  -- Get tier price from membership_tiers
  SELECT price_myr INTO v_tier_price
  FROM membership_tiers
  WHERE stripe_price_id = p_price_id;
  
  IF v_tier_price IS NULL THEN
    RETURN;
  END IF;
  
  -- Calculate and update commission
  PERFORM calculate_affiliate_commission(v_user_id, v_tier_price);
END;
$$;

-- Add unique constraint to prevent duplicate referrals
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'affiliate_referrals_referrer_referred_unique'
  ) THEN
    ALTER TABLE affiliate_referrals 
    ADD CONSTRAINT affiliate_referrals_referrer_referred_unique 
    UNIQUE (referrer_id, referred_user_id);
  END IF;
END $$;

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_referred_user 
  ON affiliate_referrals(referred_user_id);
  
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_referrer 
  ON affiliate_referrals(referrer_id);
  
CREATE INDEX IF NOT EXISTS idx_user_profiles_referral_code 
  ON user_profiles(referral_code);
