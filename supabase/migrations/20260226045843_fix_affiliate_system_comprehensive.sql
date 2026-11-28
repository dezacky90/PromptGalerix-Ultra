/*
  # Fix Affiliate System - Comprehensive

  ## Summary
  Fixes multiple issues in the affiliate system to make it fully functional
  for both users and admin monitoring.

  ## Changes

  1. **Fix admin_review_application** - Now also updates `user_profiles.user_role`
     when approving an affiliate application, so frontend role guards work correctly.

  2. **Generate referral_code** - Ensures every user has a referral_code in
     `user_profiles`. Also ensures new affiliates get one on approval.

  3. **Fix admin withdrawal processing for V2** - Creates
     `admin_process_affiliate_withdrawal` function that works with the
     `affiliate_withdrawal_requests` table (V2 system).

  4. **Fix Mark Paid in AdminAffiliateMonitor** - Creates
     `admin_mark_commission_paid` function that properly updates both
     `affiliate_referrals` and `affiliate_profiles` earnings.

  ## Security
  - All admin functions validate session token
  - No RLS changes needed
*/

-- 1. Fix admin_review_application to also update user_profiles.user_role
CREATE OR REPLACE FUNCTION admin_review_application(
  p_application_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_session_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_app record;
  v_result jsonb;
BEGIN
  IF p_session_token IS NULL THEN
    RAISE EXCEPTION 'Admin session token required';
  END IF;

  SELECT id INTO v_admin_id
  FROM admin_users
  WHERE session_token = p_session_token
    AND is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  SELECT * INTO v_app
  FROM role_applications
  WHERE id = p_application_id;

  IF v_app IS NULL THEN
    RAISE EXCEPTION 'Application not found';
  END IF;

  IF v_app.application_status != 'pending' THEN
    RAISE EXCEPTION 'Application already processed';
  END IF;

  UPDATE role_applications
  SET application_status = p_status,
      reviewed_by = v_admin_id,
      reviewed_at = now(),
      review_notes = p_admin_notes,
      updated_at = now()
  WHERE id = p_application_id;

  IF p_status = 'approved' THEN
    INSERT INTO user_roles (user_id, role, is_active, assigned_by)
    VALUES (v_app.user_id, v_app.requested_role, true, v_admin_id)
    ON CONFLICT (user_id, role)
    DO UPDATE SET is_active = true, assigned_by = v_admin_id, updated_at = now();

    UPDATE user_profiles
    SET user_role = v_app.requested_role,
        updated_at = now()
    WHERE id = v_app.user_id;

    IF v_app.requested_role = 'affiliate' THEN
      INSERT INTO affiliate_profiles (user_id, is_active)
      VALUES (v_app.user_id, true)
      ON CONFLICT (user_id) DO UPDATE SET is_active = true, updated_at = now();

      UPDATE user_profiles
      SET referral_code = CASE
            WHEN referral_code IS NULL OR referral_code = ''
            THEN 'AFF-' || UPPER(SUBSTRING(md5(v_app.user_id::text || now()::text) FROM 1 FOR 8))
            ELSE referral_code
          END,
          updated_at = now()
      WHERE id = v_app.user_id;
    END IF;

    IF v_app.requested_role = 'contributor' THEN
      INSERT INTO contributor_profiles (user_id, is_active, is_official)
      VALUES (v_app.user_id, true, false)
      ON CONFLICT (user_id) DO UPDATE SET is_active = true, updated_at = now();
    END IF;
  END IF;

  v_result := jsonb_build_object(
    'success', true,
    'application_id', p_application_id,
    'status', p_status
  );

  RETURN v_result;
END;
$$;

-- 2. Ensure all users have a referral_code
UPDATE user_profiles
SET referral_code = 'REF-' || UPPER(SUBSTRING(md5(id::text || created_at::text) FROM 1 FOR 8))
WHERE referral_code IS NULL OR referral_code = '';

-- 3. Create admin function to process V2 affiliate withdrawal requests
CREATE OR REPLACE FUNCTION admin_process_affiliate_withdrawal(
  p_request_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_session_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_request record;
  v_result jsonb;
BEGIN
  IF p_session_token IS NULL THEN
    RAISE EXCEPTION 'Admin session token required';
  END IF;

  SELECT id INTO v_admin_id
  FROM admin_users
  WHERE session_token = p_session_token
    AND is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  IF p_status NOT IN ('approved', 'rejected', 'completed') THEN
    RAISE EXCEPTION 'Invalid status. Must be approved, rejected, or completed';
  END IF;

  SELECT * INTO v_request
  FROM affiliate_withdrawal_requests
  WHERE id = p_request_id;

  IF v_request IS NULL THEN
    RAISE EXCEPTION 'Withdrawal request not found';
  END IF;

  IF v_request.status NOT IN ('pending', 'approved') THEN
    RAISE EXCEPTION 'Request already processed to final state';
  END IF;

  UPDATE affiliate_withdrawal_requests
  SET status = p_status,
      admin_notes = COALESCE(p_admin_notes, admin_notes),
      processed_by = v_admin_id,
      processed_at = now()
  WHERE id = p_request_id;

  IF p_status = 'completed' THEN
    UPDATE affiliate_profiles
    SET pending_earnings = GREATEST(pending_earnings - v_request.amount, 0),
        paid_earnings = paid_earnings + v_request.amount,
        updated_at = now()
    WHERE user_id = v_request.affiliate_id;
  END IF;

  IF p_status = 'rejected' THEN
    UPDATE affiliate_profiles
    SET pending_earnings = pending_earnings,
        updated_at = now()
    WHERE user_id = v_request.affiliate_id;
  END IF;

  v_result := jsonb_build_object(
    'success', true,
    'request_id', p_request_id,
    'status', p_status
  );

  RETURN v_result;
END;
$$;

-- 4. Create admin function to mark commission paid and update earnings
CREATE OR REPLACE FUNCTION admin_mark_commission_paid(
  p_referral_id uuid,
  p_session_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_referral record;
BEGIN
  IF p_session_token IS NULL THEN
    RAISE EXCEPTION 'Admin session token required';
  END IF;

  SELECT id INTO v_admin_id
  FROM admin_users
  WHERE session_token = p_session_token
    AND is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  SELECT * INTO v_referral
  FROM affiliate_referrals
  WHERE id = p_referral_id;

  IF v_referral IS NULL THEN
    RAISE EXCEPTION 'Referral not found';
  END IF;

  IF v_referral.commission_paid THEN
    RAISE EXCEPTION 'Commission already paid';
  END IF;

  UPDATE affiliate_referrals
  SET commission_paid = true,
      payout_date = now()
  WHERE id = p_referral_id;

  UPDATE affiliate_profiles
  SET pending_earnings = GREATEST(pending_earnings - v_referral.commission_amount, 0),
      paid_earnings = paid_earnings + v_referral.commission_amount,
      updated_at = now()
  WHERE user_id = v_referral.referrer_id;

  RETURN jsonb_build_object(
    'success', true,
    'referral_id', p_referral_id,
    'amount', v_referral.commission_amount
  );
END;
$$;

-- 5. Create improved admin_get_affiliate_withdrawals for V2
CREATE OR REPLACE FUNCTION admin_get_affiliate_withdrawals_v2(
  p_session_token text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  affiliate_id uuid,
  affiliate_email text,
  affiliate_name text,
  amount numeric,
  status text,
  payment_method text,
  bank_name text,
  bank_account_number text,
  bank_account_name text,
  notes text,
  admin_notes text,
  processed_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  IF p_session_token IS NULL THEN
    RAISE EXCEPTION 'Admin session token required';
  END IF;

  SELECT au.id INTO v_admin_id
  FROM admin_users au
  WHERE au.session_token = p_session_token
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  RETURN QUERY
  SELECT
    awr.id,
    awr.affiliate_id,
    COALESCE(u.email, 'Unknown')::text AS affiliate_email,
    COALESCE(up.full_name, 'Unknown')::text AS affiliate_name,
    awr.amount,
    awr.status,
    awr.payment_method,
    awr.bank_name,
    awr.bank_account_number,
    awr.bank_account_name,
    awr.notes,
    awr.admin_notes,
    awr.processed_at,
    awr.created_at
  FROM affiliate_withdrawal_requests awr
  LEFT JOIN auth.users u ON u.id = awr.affiliate_id
  LEFT JOIN user_profiles up ON up.id = awr.affiliate_id
  ORDER BY awr.created_at DESC;
END;
$$;
