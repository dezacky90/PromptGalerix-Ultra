/*
  # Admin: update reward settings from the Tetapan page

  Lets an admin (checked by admin session token) change:
    - affiliate_commission_percent (0–100)
    - affiliate_commission_recurring (pay on renewals too)
    - contributor_rate_per_1000_copies (RM per 1,000 paid copies, 0–1000)

  Pass NULL for any value that should stay unchanged.
*/

CREATE OR REPLACE FUNCTION admin_update_reward_settings(
  p_session_token text,
  p_affiliate_percent numeric DEFAULT NULL,
  p_affiliate_recurring boolean DEFAULT NULL,
  p_contributor_rate numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_sessions WHERE token = p_session_token AND expires_at > now()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  IF p_affiliate_percent IS NOT NULL AND (p_affiliate_percent < 0 OR p_affiliate_percent > 100) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Peratus komisen mesti antara 0 dan 100');
  END IF;
  IF p_contributor_rate IS NOT NULL AND (p_contributor_rate < 0 OR p_contributor_rate > 1000) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Kadar contributor mesti antara RM0 dan RM1000');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM site_settings) THEN
    INSERT INTO site_settings DEFAULT VALUES;
  END IF;

  UPDATE site_settings
  SET affiliate_commission_percent = COALESCE(p_affiliate_percent, affiliate_commission_percent),
      affiliate_commission_recurring = COALESCE(p_affiliate_recurring, affiliate_commission_recurring),
      contributor_rate_per_1000_copies = COALESCE(p_contributor_rate, contributor_rate_per_1000_copies);

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_update_reward_settings(text, numeric, boolean, numeric) TO anon, authenticated;
