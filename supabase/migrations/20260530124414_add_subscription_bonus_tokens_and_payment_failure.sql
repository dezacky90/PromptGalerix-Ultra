/*
  # Add subscription bonus tokens and payment failure handling

  1. New Tables
    - `subscription_bonus_tokens` - Tracks bonus tokens given per subscription to prevent duplicates
      - `id` (uuid, primary key)
      - `user_id` (uuid, FK to user_profiles)
      - `tier_slug` (text) - which tier triggered the bonus
      - `tokens_credited` (integer)
      - `subscription_period` (text) - period identifier to prevent duplicate credits
      - `created_at` (timestamptz)

  2. New Functions
    - `credit_subscription_bonus_tokens` - Credits bonus tokens when subscription activates
    - `handle_subscription_payment_failure` - Downgrades user to Free on payment failure

  3. Security
    - RLS enabled on `subscription_bonus_tokens`
    - Users can only view their own bonus records

  4. Notes
    - Basic (RM69) subscribers receive Pro-level bonus tokens (350)
    - Yearly Premium (RM229) subscribers receive Power-level bonus tokens (850)
    - Bonus is credited once per subscription period to prevent duplicates
    - Payment failure triggers downgrade to Free tier
*/

-- Table to track subscription bonus tokens (prevent duplicate credits)
CREATE TABLE IF NOT EXISTS subscription_bonus_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  tier_slug text NOT NULL,
  tokens_credited integer NOT NULL DEFAULT 0,
  subscription_period text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE subscription_bonus_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own bonus token records"
  ON subscription_bonus_tokens
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Unique constraint to prevent duplicate bonus credits per user per period
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes 
    WHERE indexname = 'idx_subscription_bonus_unique_period'
  ) THEN
    CREATE UNIQUE INDEX idx_subscription_bonus_unique_period 
    ON subscription_bonus_tokens (user_id, subscription_period);
  END IF;
END $$;

-- Function to credit bonus tokens on subscription activation
CREATE OR REPLACE FUNCTION credit_subscription_bonus_tokens(
  p_user_id uuid,
  p_tier_slug text,
  p_period_identifier text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bonus_tokens integer;
  v_package_name text;
  v_already_credited boolean;
BEGIN
  -- Determine bonus tokens based on tier
  IF p_tier_slug = 'basic' THEN
    v_bonus_tokens := 350;
    v_package_name := 'Pro';
  ELSIF p_tier_slug = 'yearly' THEN
    v_bonus_tokens := 850;
    v_package_name := 'Power';
  ELSE
    RETURN;
  END IF;

  -- Check if already credited for this period
  SELECT EXISTS (
    SELECT 1 FROM subscription_bonus_tokens
    WHERE user_id = p_user_id AND subscription_period = p_period_identifier
  ) INTO v_already_credited;

  IF v_already_credited THEN
    RAISE NOTICE 'Bonus tokens already credited for user % period %', p_user_id, p_period_identifier;
    RETURN;
  END IF;

  -- Credit the bonus tokens
  PERFORM add_user_tokens(
    p_user_id,
    v_bonus_tokens,
    'Bonus token ' || v_package_name || ' - langganan ' || p_tier_slug,
    NULL
  );

  -- Record the bonus credit
  INSERT INTO subscription_bonus_tokens (user_id, tier_slug, tokens_credited, subscription_period)
  VALUES (p_user_id, p_tier_slug, v_bonus_tokens, p_period_identifier);

  RAISE NOTICE 'Credited % bonus tokens (%) to user %', v_bonus_tokens, v_package_name, p_user_id;
END;
$$;

-- Function to handle payment failure - downgrade to free
CREATE OR REPLACE FUNCTION handle_subscription_payment_failure(
  p_customer_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_free_tier_id uuid;
BEGIN
  -- Get user_id
  SELECT user_id INTO v_user_id
  FROM stripe_customers
  WHERE customer_id = p_customer_id
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  -- Get free tier id
  SELECT id INTO v_free_tier_id
  FROM membership_tiers
  WHERE slug = 'free'
  LIMIT 1;

  -- Downgrade to free
  UPDATE user_subscriptions
  SET tier_id = v_free_tier_id,
      status = 'expired',
      auto_renew = false,
      updated_at = now()
  WHERE user_id = v_user_id;

  -- Create a notification for the user
  INSERT INTO notifications (user_id, title, message, type)
  VALUES (
    v_user_id,
    'Langganan Tamat',
    'Pembayaran langganan anda gagal. Akaun anda telah diturunkan ke pelan Free. Sila kemas kini maklumat pembayaran anda untuk meneruskan langganan.',
    'warning'
  );

  RAISE NOTICE 'Downgraded user % to free due to payment failure', v_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION credit_subscription_bonus_tokens TO authenticated;
GRANT EXECUTE ON FUNCTION handle_subscription_payment_failure TO authenticated;
