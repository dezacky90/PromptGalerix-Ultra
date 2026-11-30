/*
# Enforce copy-prompt quota per plan tier

## Purpose
Free users get 10 copies/month, Basic 300/month, Premium unlimited.
The app currently increments copy counts without checking any limit.
This migration adds server-side quota enforcement.

## Security
- `check_copy_quota` is SECURITY DEFINER, derives caller from auth.uid().
- `record_prompt_copy` enforces quota before inserting.
*/

-- ── Helper: copy quota per tier slug ──
CREATE OR REPLACE FUNCTION copy_quota_for_tier(p_slug text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_slug
    WHEN 'free'     THEN 10
    WHEN 'basic'    THEN 300
    WHEN 'premium'  THEN NULL
    WHEN 'yearly'   THEN NULL
    WHEN 'company'  THEN NULL
    WHEN 'lifetime' THEN NULL
    ELSE 10
  END;
$$;

-- ── Check copy quota for the calling user ──
CREATE OR REPLACE FUNCTION check_copy_quota(
  OUT allowed boolean,
  OUT used_count integer,
  OUT limit_val integer,
  OUT tier_slug text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_tier  text;
  v_limit integer;
  v_used  integer;
  v_month integer := EXTRACT(MONTH FROM now())::int;
  v_year  integer := EXTRACT(YEAR FROM now())::int;
BEGIN
  IF v_uid IS NULL THEN
    allowed    := true;
    used_count := 0;
    limit_val  := NULL;
    tier_slug  := 'free';
    RETURN;
  END IF;

  SELECT mt.slug INTO v_tier
  FROM user_subscriptions us
  JOIN membership_tiers mt ON mt.id = us.tier_id
  WHERE us.user_id = v_uid AND us.status = 'active'
  ORDER BY
    CASE mt.slug
      WHEN 'free' THEN 0 WHEN 'basic' THEN 1 WHEN 'premium' THEN 2
      WHEN 'yearly' THEN 2 WHEN 'company' THEN 3 WHEN 'lifetime' THEN 3
      ELSE 0
    END DESC
  LIMIT 1;

  v_tier  := COALESCE(v_tier, 'free');
  v_limit := copy_quota_for_tier(v_tier);

  SELECT COUNT(*)::int INTO v_used
  FROM user_prompt_copies
  WHERE user_id = v_uid
    AND EXTRACT(MONTH FROM created_at)::int = v_month
    AND EXTRACT(YEAR  FROM created_at)::int = v_year;

  used_count := v_used;
  limit_val  := v_limit;
  tier_slug  := v_tier;

  IF v_limit IS NULL THEN
    allowed := true;
  ELSE
    allowed := (v_used < v_limit);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION check_copy_quota FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION check_copy_quota TO authenticated;

-- ── record_prompt_copy: enforce quota before inserting ──
CREATE OR REPLACE FUNCTION record_prompt_copy(p_user_id uuid, p_prompt_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed boolean;
  v_limit   integer;
  v_tier    text;
  v_used    integer;
BEGIN
  SELECT c.allowed, c.used_count, c.limit_val, c.tier_slug
    INTO v_allowed, v_used, v_limit, v_tier
  FROM check_copy_quota() AS c;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'COPY_QUOTA_EXCEEDED'
      USING DETAIL = format('Limit %s, used %s, tier %s', v_limit, v_used, v_tier);
  END IF;

  INSERT INTO user_prompt_copies (user_id, prompt_id)
  VALUES (p_user_id, p_prompt_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION record_prompt_copy(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_prompt_copy(uuid, uuid) TO authenticated;
