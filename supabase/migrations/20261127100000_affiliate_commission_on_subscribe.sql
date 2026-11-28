/*
  # Affiliate: 20% commission when a referred customer subscribes

  Before this migration the referral link (?ref=CODE) was never linked to new
  accounts and the Stripe webhook never credited commission, so affiliates
  were not actually paid. This wires the whole flow:

    1. claim_referral(code)  – called by the app after a referred user signs in.
       Links the new user to the affiliate (one referrer per user, no self-referral).
    2. record_affiliate_commission(user, amount, source_id) – called by the
       stripe-webhook (service role) for every successful paid membership
       payment. Credits commission_percent of the amount to the affiliate's
       affiliate_profiles.pending_earnings (the balance used for withdrawals).

  Settings (site_settings):
    - affiliate_commission_percent  default 20
    - affiliate_commission_recurring default true  (also pay on renewals;
      set false to pay on the first payment only)

  Safety:
    - Each Stripe invoice / checkout session is credited at most once
      (affiliate_commissions.source_id is unique).
    - Only users with an affiliate profile (approved affiliates) earn.
    - Referral must be claimed within 7 days of the account being created.
*/

-- 1. Settings
ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS affiliate_commission_percent numeric(5,2) NOT NULL DEFAULT 20.00,
  ADD COLUMN IF NOT EXISTS affiliate_commission_recurring boolean NOT NULL DEFAULT true;

-- 2. Commission ledger
CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_id uuid REFERENCES affiliate_referrals(id) ON DELETE SET NULL,
  source_id text NOT NULL UNIQUE,
  gross_amount numeric(10,2) NOT NULL,
  commission_percent numeric(5,2) NOT NULL,
  commission_amount numeric(10,2) NOT NULL,
  is_renewal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_referrer ON affiliate_commissions(referrer_id, created_at DESC);

ALTER TABLE affiliate_commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Affiliates can view their own commissions" ON affiliate_commissions;
CREATE POLICY "Affiliates can view their own commissions"
  ON affiliate_commissions
  FOR SELECT
  TO authenticated
  USING (referrer_id = auth.uid());

-- 3. Link a new user to the affiliate who referred them
CREATE OR REPLACE FUNCTION claim_referral(p_referral_code text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_code text;
  v_referrer_id uuid;
  v_created_at timestamptz;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_signed_in');
  END IF;

  SELECT created_at, COALESCE(NULLIF(TRIM(p_referral_code), ''), raw_user_meta_data->>'referral_code')
  INTO v_created_at, v_code
  FROM auth.users WHERE id = v_user_id;

  IF v_code IS NULL OR v_code = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'no_code');
  END IF;

  -- Only new accounts can be referred
  IF v_created_at < now() - interval '7 days' THEN
    RETURN jsonb_build_object('success', false, 'error', 'account_too_old');
  END IF;

  -- One referrer per user
  IF EXISTS (SELECT 1 FROM affiliate_referrals WHERE referred_user_id = v_user_id) THEN
    RETURN jsonb_build_object('success', true, 'already', true);
  END IF;

  SELECT id INTO v_referrer_id FROM user_profiles WHERE UPPER(referral_code) = UPPER(v_code) LIMIT 1;

  IF v_referrer_id IS NULL OR v_referrer_id = v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_code');
  END IF;

  INSERT INTO affiliate_referrals (referrer_id, referred_user_id, referral_code, signup_completed, click_count, status)
  VALUES (v_referrer_id, v_user_id, v_code, true, 1, 'pending')
  ON CONFLICT (referrer_id, referred_user_id) DO NOTHING;

  UPDATE affiliate_profiles
  SET total_referrals = COALESCE(total_referrals, 0) + 1
  WHERE user_id = v_referrer_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION claim_referral(text) TO authenticated;

-- 4. Credit commission for a successful membership payment (webhook only)
CREATE OR REPLACE FUNCTION record_affiliate_commission(
  p_referred_user_id uuid,
  p_amount numeric,
  p_source_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_referral affiliate_referrals%ROWTYPE;
  v_percent numeric;
  v_recurring boolean;
  v_commission numeric(10,2);
  v_is_renewal boolean;
  v_inserted integer;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_source_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_input');
  END IF;

  SELECT * INTO v_referral
  FROM affiliate_referrals
  WHERE referred_user_id = p_referred_user_id
  ORDER BY created_at
  LIMIT 1;

  IF v_referral.id IS NULL THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'not_referred');
  END IF;

  -- Referrer must be an approved affiliate
  IF NOT EXISTS (SELECT 1 FROM affiliate_profiles WHERE user_id = v_referral.referrer_id) THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'referrer_not_affiliate');
  END IF;

  SELECT COALESCE(MAX(affiliate_commission_percent), 20.00),
         COALESCE(bool_or(affiliate_commission_recurring), true)
  INTO v_percent, v_recurring
  FROM site_settings;

  v_is_renewal := EXISTS (SELECT 1 FROM affiliate_commissions WHERE referred_user_id = p_referred_user_id);

  IF v_is_renewal AND NOT v_recurring THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'first_payment_only');
  END IF;

  v_commission := ROUND(p_amount * v_percent / 100.0, 2);
  IF v_commission <= 0 THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'zero_commission');
  END IF;

  INSERT INTO affiliate_commissions (referrer_id, referred_user_id, referral_id, source_id, gross_amount, commission_percent, commission_amount, is_renewal)
  VALUES (v_referral.referrer_id, p_referred_user_id, v_referral.id, p_source_id, p_amount, v_percent, v_commission, v_is_renewal)
  ON CONFLICT (source_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted = 0 THEN
    RETURN jsonb_build_object('success', true, 'skipped', 'already_credited');
  END IF;

  UPDATE affiliate_referrals
  SET subscription_created = true,
      commission_amount = COALESCE(commission_amount, 0) + v_commission,
      status = 'completed',
      updated_at = now()
  WHERE id = v_referral.id;

  UPDATE affiliate_profiles
  SET total_earnings = COALESCE(total_earnings, 0) + v_commission,
      pending_earnings = COALESCE(pending_earnings, 0) + v_commission,
      active_referrals = COALESCE(active_referrals, 0) + CASE WHEN v_is_renewal THEN 0 ELSE 1 END
  WHERE user_id = v_referral.referrer_id;

  RETURN jsonb_build_object('success', true, 'commission', v_commission);
END;
$$;

REVOKE ALL ON FUNCTION record_affiliate_commission(uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION record_affiliate_commission(uuid, numeric, text) TO service_role;

-- 5. Old helpers stay callable but no longer allowed from the browser
REVOKE ALL ON FUNCTION calculate_affiliate_commission(uuid, numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION track_referral_signup(text, uuid) FROM PUBLIC, anon, authenticated;
