/*
  # Admin platform analytics (monitoring)

  One call returns everything the admin Analitik page needs, for a period
  (7 / 30 / 90 days) compared with the period before it:

    - users: total, new, active (logged in), pending approval, daily sign-ups
    - copies: all-time, in period, daily copies, top prompts and categories
    - subscriptions: paid members by tier and an estimated monthly revenue
    - money owed: affiliate and contributor balances, pending withdrawals,
      commissions and copy earnings credited in the period
    - learning: completions in period

  Admins are not Supabase Auth users, so RLS hides most tables from them.
  This function is SECURITY DEFINER and checks the admin session token first.
*/

CREATE OR REPLACE FUNCTION admin_get_platform_analytics(
  p_session_token text,
  p_days integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_days integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
  v_from timestamptz;
  v_prev timestamptz;
  v_result jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions WHERE token = p_session_token AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  v_from := date_trunc('day', now()) - make_interval(days => v_days - 1);
  v_prev := v_from - make_interval(days => v_days);

  SELECT jsonb_build_object(
    'success', true,
    'days', v_days,

    'users', jsonb_build_object(
      'total', (SELECT count(*) FROM user_profiles),
      'new', (SELECT count(*) FROM user_profiles WHERE created_at >= v_from),
      'new_prev', (SELECT count(*) FROM user_profiles WHERE created_at >= v_prev AND created_at < v_from),
      'active', (SELECT count(*) FROM user_profiles WHERE last_login >= v_from),
      'pending', (SELECT count(*) FROM user_profiles WHERE status = 'pending')
    ),

    'signups_by_day', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('d', to_char(d, 'YYYY-MM-DD'), 'n', COALESCE(c.n, 0)) ORDER BY d), '[]'::jsonb)
      FROM generate_series(v_from, date_trunc('day', now()), interval '1 day') AS d
      LEFT JOIN (
        SELECT date_trunc('day', created_at) AS day, count(*) AS n
        FROM user_profiles WHERE created_at >= v_from GROUP BY 1
      ) c ON c.day = d
    ),

    'copies', jsonb_build_object(
      'all_time', (SELECT COALESCE(sum(copy_count), 0) FROM prompts),
      'period', (SELECT count(*) FROM user_prompt_copies WHERE created_at >= v_from),
      'prev', (SELECT count(*) FROM user_prompt_copies WHERE created_at >= v_prev AND created_at < v_from)
    ),

    'copies_by_day', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('d', to_char(d, 'YYYY-MM-DD'), 'n', COALESCE(c.n, 0)) ORDER BY d), '[]'::jsonb)
      FROM generate_series(v_from, date_trunc('day', now()), interval '1 day') AS d
      LEFT JOIN (
        SELECT date_trunc('day', created_at) AS day, count(*) AS n
        FROM user_prompt_copies WHERE created_at >= v_from GROUP BY 1
      ) c ON c.day = d
    ),

    'top_prompts', (
      SELECT COALESCE(jsonb_agg(t ORDER BY t.n DESC), '[]'::jsonb) FROM (
        SELECT p.id, p.title, p.category, p.image_url, count(*) AS n
        FROM user_prompt_copies c JOIN prompts p ON p.id = c.prompt_id
        WHERE c.created_at >= v_from
        GROUP BY p.id, p.title, p.category, p.image_url
        ORDER BY n DESC LIMIT 5
      ) t
    ),

    'categories', (
      SELECT COALESCE(jsonb_agg(t ORDER BY t.n DESC), '[]'::jsonb) FROM (
        SELECT COALESCE(p.category, 'Lain-lain') AS category, count(*) AS n
        FROM user_prompt_copies c JOIN prompts p ON p.id = c.prompt_id
        WHERE c.created_at >= v_from
        GROUP BY 1 ORDER BY n DESC LIMIT 8
      ) t
    ),

    'subscriptions', jsonb_build_object(
      'paid_active', (
        SELECT count(*) FROM user_subscriptions s JOIN membership_tiers t ON t.id = s.tier_id
        WHERE s.status = 'active' AND t.price_myr > 0
          AND (s.subscription_ends_at IS NULL OR s.subscription_ends_at > now())
      ),
      'new_paid', (
        SELECT count(*) FROM user_subscriptions s JOIN membership_tiers t ON t.id = s.tier_id
        WHERE t.price_myr > 0 AND s.subscription_starts_at >= v_from
      ),
      'est_monthly_revenue', (
        SELECT COALESCE(sum(t.price_myr), 0) FROM user_subscriptions s JOIN membership_tiers t ON t.id = s.tier_id
        WHERE s.status = 'active' AND t.price_myr > 0
          AND t.slug NOT IN ('lifetime', 'company')
          AND (s.subscription_ends_at IS NULL OR s.subscription_ends_at > now())
      ),
      'by_tier', (
        SELECT COALESCE(jsonb_agg(x ORDER BY x.price DESC), '[]'::jsonb) FROM (
          SELECT t.name, t.slug, t.price_myr AS price, count(s.id) AS n
          FROM membership_tiers t
          LEFT JOIN user_subscriptions s ON s.tier_id = t.id AND s.status = 'active'
            AND (s.subscription_ends_at IS NULL OR s.subscription_ends_at > now())
          WHERE t.price_myr > 0
          GROUP BY t.name, t.slug, t.price_myr
        ) x
      )
    ),

    'payouts', jsonb_build_object(
      'affiliate_balance', (SELECT COALESCE(sum(pending_earnings), 0) FROM affiliate_profiles),
      'contributor_balance', (SELECT COALESCE(sum(pending_earnings), 0) FROM contributor_profiles),
      'commissions_period', (SELECT COALESCE(sum(commission_amount), 0) FROM affiliate_commissions WHERE created_at >= v_from),
      'copy_earnings_period', (SELECT COALESCE(sum(amount), 0) FROM contributor_copy_events WHERE created_at >= v_from),
      'withdrawals_pending', (
        (SELECT COALESCE(sum(amount), 0) FROM withdrawal_requests WHERE status = 'pending')
        + (SELECT COALESCE(sum(amount), 0) FROM contributor_withdrawal_requests WHERE status = 'pending')
      ),
      'affiliates', (SELECT count(*) FROM affiliate_profiles),
      'contributors', (SELECT count(*) FROM contributor_profiles),
      'referrals_period', (SELECT count(*) FROM affiliate_referrals WHERE created_at >= v_from)
    ),

    'learning', jsonb_build_object(
      'completions_period', (SELECT count(*) FROM user_learning_progress WHERE is_completed AND completed_at >= v_from)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_platform_analytics(text, integer) TO anon, authenticated;
