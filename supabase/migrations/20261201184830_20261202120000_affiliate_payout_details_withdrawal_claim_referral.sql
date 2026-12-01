/*
# Affiliate payout details, withdrawal requests, and referral claiming

1. Plain-English summary
   - Affiliates can now SAVE their payout details (bank account or PayPal) from the
     browser. Details are stored on their affiliate profile (payout_method +
     payout_details) through a secure function, so a caller can never touch
     commission balances or rates.
   - Affiliates can now SUBMIT a withdrawal request that carries their saved payout
     details. The function re-checks the minimum payout, available balance, and that
     no request is already pending — client-side checks are only a convenience.
   - Referral links now actually record the referral: the browser calls a one
     argument version of claim_referral that identifies the caller from the signed-in
     session (the old version required passing the new user id, which the browser
     never sent, so referrals were silently dropped).

2. Functions
   - `save_affiliate_payout_details(p_payout_method text, p_payout_details jsonb) RETURNS jsonb`
     SECURITY DEFINER; derives the caller from auth.uid(); only updates
     payout_method and payout_details on the caller's own affiliate_profiles row.
   - `submit_affiliate_withdrawal_request(p_amount numeric, p_payout_method text, p_payout_details jsonb) RETURNS jsonb`
     SECURITY DEFINER; replaces the old one-argument version that could not carry
     payout details. Validates the payout method, minimum payout, available balance,
     and pending-request uniqueness before inserting into
     affiliate_withdrawal_requests.
   - `claim_referral(p_referral_code text) RETURNS jsonb`
     new one-argument variant for the browser; links the signed-in user to the
     affiliate owning the code (user_profiles.referred_by) and records the row in
     affiliate_referrals. Self-referral and unknown codes are rejected.

3. Security
   - All three functions are SECURITY DEFINER with SET search_path = public.
   - save_affiliate_payout_details and submit_affiliate_withdrawal_request are
     revoked from PUBLIC/anon and granted to authenticated only.
   - claim_referral is granted to anon and authenticated (it runs right after
     sign-up); it only ever writes referral attribution for the caller itself.
   - No grants on tables are changed; balances stay non-writable through the API.
*/

CREATE OR REPLACE FUNCTION public.save_affiliate_payout_details(
  p_payout_method text,
  p_payout_details jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_payout_method NOT IN ('bank_transfer', 'paypal', 'wise', 'other') THEN
    RAISE EXCEPTION 'Invalid payout method';
  END IF;

  UPDATE affiliate_profiles
  SET payout_method = p_payout_method,
      payout_details = p_payout_details,
      updated_at = now()
  WHERE user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Affiliate profile not found';
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

DROP FUNCTION IF EXISTS public.submit_affiliate_withdrawal_request(numeric);

CREATE OR REPLACE FUNCTION public.submit_affiliate_withdrawal_request(
  p_amount numeric,
  p_payout_method text,
  p_payout_details jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_pending numeric;
  v_minimum numeric;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_payout_method NOT IN ('bank_transfer', 'paypal', 'wise', 'other') THEN
    RAISE EXCEPTION 'Invalid payout method';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Invalid withdrawal amount';
  END IF;

  SELECT COALESCE(pending_earnings, 0), COALESCE(minimum_payout, 50)
  INTO v_pending, v_minimum
  FROM affiliate_profiles
  WHERE user_id = v_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Affiliate profile not found';
  END IF;

  IF p_amount < v_minimum THEN
    RAISE EXCEPTION 'Minimum withdrawal amount is RM%', v_minimum;
  END IF;

  IF p_amount > v_pending THEN
    RAISE EXCEPTION 'Insufficient balance';
  END IF;

  IF EXISTS (
    SELECT 1 FROM affiliate_withdrawal_requests
    WHERE user_id = v_user_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'A withdrawal request is already pending';
  END IF;

  INSERT INTO affiliate_withdrawal_requests (user_id, amount, status, payout_method, payout_details)
  VALUES (v_user_id, p_amount, 'pending', p_payout_method, p_payout_details);

  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_referral(p_referral_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_affiliate_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  IF p_referral_code IS NULL OR btrim(p_referral_code) = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_code');
  END IF;

  SELECT id INTO v_affiliate_id
  FROM user_profiles
  WHERE referral_code = btrim(p_referral_code)
  LIMIT 1;

  IF v_affiliate_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_code');
  END IF;

  IF v_affiliate_id = v_user_id THEN
    RETURN jsonb_build_object('success', false, 'error', 'self_referral');
  END IF;

  UPDATE user_profiles
  SET referred_by = v_affiliate_id
  WHERE id = v_user_id AND referred_by IS NULL;

  INSERT INTO affiliate_referrals (affiliate_id, referred_user_id, referral_code, status)
  VALUES (v_affiliate_id, v_user_id, btrim(p_referral_code), 'active')
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_affiliate_payout_details(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_affiliate_payout_details(text, jsonb) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.submit_affiliate_withdrawal_request(numeric, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_affiliate_withdrawal_request(numeric, text, jsonb) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.claim_referral(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_referral(text) TO anon, authenticated;
