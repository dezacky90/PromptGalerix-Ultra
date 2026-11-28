/*
  # Admin monitoring for the Affiliate and Contributor programs

  Admins are not Supabase Auth users, so RLS hides these tables from the
  browser. Both functions check the admin session token first.

  admin_get_affiliate_overview(token)
    - affiliates: profile + name/email/referral code, referrals, subscribed
      referrals, total / pending / paid earnings, commission in last 30 days
    - commissions: latest 100 credited commissions (who earned, from whom)
    - referrals: latest 200 referrals with names and status
    - totals: balance owed, commissions in last 30 days, pending withdrawals

  admin_get_contributor_overview(token)
    - contributors: profile + name/email, published prompts, total copies,
      paid copies, earnings, earnings in last 30 days
    - top_prompts: contributor prompts ranked by earnings
    - totals: balance owed, copy earnings in last 30 days, pending submissions,
      pending withdrawals, current rate per 1,000 copies
*/

CREATE OR REPLACE FUNCTION admin_get_affiliate_overview(p_session_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from timestamptz := now() - interval '30 days';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_sessions WHERE token = p_session_token AND expires_at > now()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'percent', (SELECT COALESCE(MAX(affiliate_commission_percent), 20) FROM site_settings),
    'affiliates', (
      SELECT COALESCE(jsonb_agg(x ORDER BY x.total_earnings DESC, x.referrals DESC), '[]'::jsonb) FROM (
        SELECT ap.user_id, COALESCE(up.full_name, 'Tanpa nama') AS name, up.email, up.referral_code,
               ap.is_active, ap.created_at,
               (SELECT count(*) FROM affiliate_referrals r WHERE r.referrer_id = ap.user_id) AS referrals,
               (SELECT count(*) FROM affiliate_referrals r WHERE r.referrer_id = ap.user_id AND r.subscription_created) AS subscribed,
               COALESCE(ap.total_earnings, 0) AS total_earnings,
               COALESCE(ap.pending_earnings, 0) AS pending_earnings,
               COALESCE(ap.paid_earnings, 0) AS paid_earnings,
               (SELECT COALESCE(sum(c.commission_amount), 0) FROM affiliate_commissions c WHERE c.referrer_id = ap.user_id AND c.created_at >= v_from) AS earned_30d
        FROM affiliate_profiles ap
        LEFT JOIN user_profiles up ON up.id = ap.user_id
      ) x
    ),
    'commissions', (
      SELECT COALESCE(jsonb_agg(x ORDER BY x.created_at DESC), '[]'::jsonb) FROM (
        SELECT c.id, c.created_at, c.gross_amount, c.commission_percent, c.commission_amount, c.is_renewal,
               COALESCE(a.full_name, a.email, 'Tanpa nama') AS affiliate_name,
               COALESCE(b.full_name, b.email, 'Tanpa nama') AS customer_name
        FROM affiliate_commissions c
        LEFT JOIN user_profiles a ON a.id = c.referrer_id
        LEFT JOIN user_profiles b ON b.id = c.referred_user_id
        ORDER BY c.created_at DESC LIMIT 100
      ) x
    ),
    'referrals', (
      SELECT COALESCE(jsonb_agg(x ORDER BY x.created_at DESC), '[]'::jsonb) FROM (
        SELECT r.id, r.created_at, r.subscription_created, COALESCE(r.commission_amount, 0) AS commission_amount,
               COALESCE(a.full_name, a.email, 'Tanpa nama') AS affiliate_name,
               COALESCE(b.full_name, 'Tanpa nama') AS customer_name, b.email AS customer_email
        FROM affiliate_referrals r
        LEFT JOIN user_profiles a ON a.id = r.referrer_id
        LEFT JOIN user_profiles b ON b.id = r.referred_user_id
        ORDER BY r.created_at DESC LIMIT 200
      ) x
    ),
    'totals', jsonb_build_object(
      'balance_owed', (SELECT COALESCE(sum(pending_earnings), 0) FROM affiliate_profiles),
      'paid_out', (SELECT COALESCE(sum(paid_earnings), 0) FROM affiliate_profiles),
      'commissions_30d', (SELECT COALESCE(sum(commission_amount), 0) FROM affiliate_commissions WHERE created_at >= v_from),
      'referrals_30d', (SELECT count(*) FROM affiliate_referrals WHERE created_at >= v_from),
      'withdrawals_pending', (SELECT COALESCE(sum(amount), 0) FROM withdrawal_requests WHERE status = 'pending'),
      'withdrawals_pending_count', (SELECT count(*) FROM withdrawal_requests WHERE status = 'pending')
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_contributor_overview(p_session_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from timestamptz := now() - interval '30 days';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_sessions WHERE token = p_session_token AND expires_at > now()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'rate_per_1000', (SELECT COALESCE(MAX(contributor_rate_per_1000_copies), 10) FROM site_settings),
    'contributors', (
      SELECT COALESCE(jsonb_agg(x ORDER BY x.total_earnings DESC, x.paid_copies DESC), '[]'::jsonb) FROM (
        SELECT cp.user_id, COALESCE(up.full_name, 'Tanpa nama') AS name, up.email, cp.created_at,
               (SELECT count(*) FROM prompts p WHERE p.user_id = cp.user_id AND p.created_by = 'Contributor') AS prompts,
               (SELECT COALESCE(sum(p.copy_count), 0) FROM prompts p WHERE p.user_id = cp.user_id AND p.created_by = 'Contributor') AS total_copies,
               COALESCE(cp.paid_copies, 0) AS paid_copies,
               COALESCE(cp.total_earnings, 0) AS total_earnings,
               COALESCE(cp.pending_earnings, 0) AS pending_earnings,
               COALESCE(cp.paid_earnings, 0) AS paid_earnings,
               (SELECT COALESCE(sum(e.amount), 0) FROM contributor_copy_events e WHERE e.contributor_id = cp.user_id AND e.created_at >= v_from) AS earned_30d
        FROM contributor_profiles cp
        LEFT JOIN user_profiles up ON up.id = cp.user_id
      ) x
    ),
    'top_prompts', (
      SELECT COALESCE(jsonb_agg(x ORDER BY x.contributor_earnings DESC), '[]'::jsonb) FROM (
        SELECT p.id, p.title, p.category, p.image_url, p.copy_count, p.contributor_paid_copies, p.contributor_earnings,
               COALESCE(up.full_name, up.email, 'Tanpa nama') AS contributor_name
        FROM prompts p
        LEFT JOIN user_profiles up ON up.id = p.user_id
        WHERE p.created_by = 'Contributor'
        ORDER BY p.contributor_earnings DESC, p.copy_count DESC
        LIMIT 20
      ) x
    ),
    'totals', jsonb_build_object(
      'balance_owed', (SELECT COALESCE(sum(pending_earnings), 0) FROM contributor_profiles),
      'paid_out', (SELECT COALESCE(sum(paid_earnings), 0) FROM contributor_profiles),
      'paid_copies', (SELECT COALESCE(sum(paid_copies), 0) FROM contributor_profiles),
      'earned_30d', (SELECT COALESCE(sum(amount), 0) FROM contributor_copy_events WHERE created_at >= v_from),
      'published', (SELECT count(*) FROM prompts WHERE created_by = 'Contributor'),
      'pending_submissions', (SELECT count(*) FROM contributor_submissions WHERE status = 'pending'),
      'withdrawals_pending', (SELECT COALESCE(sum(amount), 0) FROM contributor_withdrawal_requests WHERE status = 'pending'),
      'withdrawals_pending_count', (SELECT count(*) FROM contributor_withdrawal_requests WHERE status = 'pending')
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_affiliate_overview(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_get_contributor_overview(text) TO anon, authenticated;
