/*
# Full admin affiliate overview function

1. Purpose
   - Replaces the old `admin_get_affiliate_overview(text)` which only returned
     four totals, causing the admin affiliate monitor page to crash with
     "Cannot read properties of undefined" because the page expects
     { success, percent, affiliates, commissions, referrals, totals }.

2. What it returns
   - `success` (true), `percent` (default commission rate).
   - `affiliates`: every affiliate profile with the person's name, email and
     referral code, plus counts of referrals, subscribed referrals, total /
     pending / paid earnings and earnings in the last 30 days.
   - `commissions`: the 100 latest commission records with the affiliate and
     customer names.
   - `referrals`: the 200 latest referrals with the affiliate and customer
     details, whether the referral subscribed, and the commission earned.
   - `totals`: balance owed (pending earnings), paid out, commissions and
     referrals in the last 30 days, plus pending withdrawal amount and count.

3. Security
   - SECURITY DEFINER, `SET search_path = public`.
   - Session is verified against `admin_sessions` (token + expiry); an invalid
     or expired token raises an exception.
   - EXECUTE granted to anon and authenticated (the page sends the session
     token as a parameter; the check inside the function is the gate).
*/

CREATE OR REPLACE FUNCTION public.admin_get_affiliate_overview(p_session_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_affiliates jsonb;
  v_commissions jsonb;
  v_referrals jsonb;
  v_totals jsonb;
BEGIN
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  SELECT COALESCE(jsonb_agg(t ORDER BY t.pending_earnings DESC, t.referrals DESC), '[]'::jsonb)
  INTO v_affiliates
  FROM (
    SELECT
      ap.user_id,
      COALESCE(NULLIF(up.full_name, ''), split_part(COALESCE(up.email, u.email::text, ''), '@', 1))::text AS name,
      COALESCE(up.email, u.email::text, '')::text AS email,
      up.referral_code,
      ap.is_active,
      ap.created_at,
      (SELECT count(*)::int FROM affiliate_referrals r WHERE r.affiliate_id = ap.user_id) AS referrals,
      (SELECT count(DISTINCT c.referred_user_id)::int FROM affiliate_commissions c WHERE c.affiliate_id = ap.user_id) AS subscribed,
      COALESCE(ap.total_earnings, 0)::numeric AS total_earnings,
      COALESCE(ap.pending_earnings, 0)::numeric AS pending_earnings,
      COALESCE(ap.paid_earnings, 0)::numeric AS paid_earnings,
      (SELECT COALESCE(sum(c.amount), 0)::numeric FROM affiliate_commissions c
        WHERE c.affiliate_id = ap.user_id AND c.created_at > now() - interval '30 days') AS earned_30d
    FROM affiliate_profiles ap
    LEFT JOIN user_profiles up ON up.id = ap.user_id
    LEFT JOIN auth.users u ON u.id = ap.user_id
    WHERE ap.is_active = true
  ) t;

  SELECT COALESCE(jsonb_agg(t ORDER BY t.created_at DESC), '[]'::jsonb)
  INTO v_commissions
  FROM (
    SELECT
      c.id,
      c.created_at,
      c.amount::numeric AS commission_amount,
      COALESCE(ap.commission_rate, 20)::numeric AS commission_percent,
      ROUND(c.amount / GREATEST(COALESCE(ap.commission_rate, 20), 0.01) * 100, 2)::numeric AS gross_amount,
      false AS is_renewal,
      COALESCE(NULLIF(up.full_name, ''), split_part(COALESCE(up.email, u.email::text, ''), '@', 1), 'Affiliate')::text AS affiliate_name,
      COALESCE(NULLIF(cup.full_name, ''), split_part(COALESCE(cup.email, cu.email::text, ''), '@', 1), 'Pelanggan')::text AS customer_name
    FROM affiliate_commissions c
    JOIN affiliate_profiles ap ON ap.user_id = c.affiliate_id
    LEFT JOIN user_profiles up ON up.id = c.affiliate_id
    LEFT JOIN auth.users u ON u.id = c.affiliate_id
    LEFT JOIN user_profiles cup ON cup.id = c.referred_user_id
    LEFT JOIN auth.users cu ON cu.id = c.referred_user_id
    ORDER BY c.created_at DESC
    LIMIT 100
  ) t;

  SELECT COALESCE(jsonb_agg(t ORDER BY t.created_at DESC), '[]'::jsonb)
  INTO v_referrals
  FROM (
    SELECT
      r.id,
      r.created_at,
      r.subscription_created,
      COALESCE(c.total_commission, 0)::numeric AS commission_amount,
      COALESCE(NULLIF(up.full_name, ''), split_part(COALESCE(up.email, u.email::text, ''), '@', 1), 'Affiliate')::text AS affiliate_name,
      COALESCE(NULLIF(rup.full_name, ''), split_part(COALESCE(rup.email, ru.email::text, ''), '@', 1), 'Pelanggan')::text AS customer_name,
      COALESCE(rup.email, ru.email::text, '')::text AS customer_email
    FROM affiliate_referrals r
    LEFT JOIN user_profiles up ON up.id = r.affiliate_id
    LEFT JOIN auth.users u ON u.id = r.affiliate_id
    LEFT JOIN user_profiles rup ON rup.id = r.referred_user_id
    LEFT JOIN auth.users ru ON ru.id = r.referred_user_id
    LEFT JOIN (
      SELECT affiliate_id, referred_user_id, sum(amount) AS total_commission
      FROM affiliate_commissions GROUP BY affiliate_id, referred_user_id
    ) c ON c.affiliate_id = r.affiliate_id AND c.referred_user_id = r.referred_user_id
    ORDER BY r.created_at DESC
    LIMIT 200
  ) t;

  SELECT jsonb_build_object(
    'balance_owed',
      (SELECT COALESCE(sum(pending_earnings), 0)::numeric FROM affiliate_profiles WHERE is_active = true),
    'paid_out',
      (SELECT COALESCE(sum(paid_earnings), 0)::numeric FROM affiliate_profiles),
    'commissions_30d',
      (SELECT COALESCE(sum(amount), 0)::numeric FROM affiliate_commissions WHERE created_at > now() - interval '30 days'),
    'referrals_30d',
      (SELECT count(*)::int FROM affiliate_referrals WHERE created_at > now() - interval '30 days'),
    'withdrawals_pending',
      (SELECT COALESCE(sum(amount), 0)::numeric FROM affiliate_withdrawal_requests WHERE status = 'pending'),
    'withdrawals_pending_count',
      (SELECT count(*)::int FROM affiliate_withdrawal_requests WHERE status = 'pending')
  )
  INTO v_totals;

  RETURN jsonb_build_object(
    'success', true,
    'percent', COALESCE((SELECT max(commission_rate) FROM affiliate_profiles), 20)::numeric,
    'affiliates', v_affiliates,
    'commissions', v_commissions,
    'referrals', v_referrals,
    'totals', v_totals
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_affiliate_overview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_get_affiliate_overview(text) TO anon, authenticated;
