/*
# Fix admin Lifetime subscription assignment

1. Purpose
- Ensures an administrator can upgrade a Free user to the admin-only Lifetime package.
- Prevents PostgreSQL from interpreting the Lifetime expiration value as text.

2. Modified database objects
- Replaces `public.admin_upsert_user_subscription(text, uuid, text, text)`.
- Keeps the existing `membership_tiers`, `user_subscriptions`, `admin_users`, and
  `admin_sessions` tables unchanged.

3. Subscription behavior
- Lifetime assignments are active immediately.
- Lifetime has `subscription_ends_at = NULL`, which means it never expires.
- Lifetime has `auto_renew = false` and `payment_method = 'admin'`.
- Assigning Lifetime updates an existing subscription row instead of creating a duplicate.
- Other package assignments preserve their existing end date and renewal settings.

4. Security
- The function remains `SECURITY DEFINER` with `SET search_path = public`.
- The supplied session token must match a non-expired session belonging to an active admin.
- Execution remains available to the browser roles only because authorization is enforced
  inside the function; the function is not callable without a valid admin session.

5. Important notes
- No rows are deleted.
- No columns are dropped, renamed, or retyped.
- The explicit `NULL::timestamptz` cast removes the timestamp-versus-text type mismatch.
*/

CREATE OR REPLACE FUNCTION public.admin_upsert_user_subscription(
  p_session_token text,
  p_user_id uuid,
  p_tier_slug text,
  p_status text DEFAULT 'active'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_tier_id uuid;
  v_slug text;
  v_status text := COALESCE(NULLIF(lower(trim(p_status)), ''), 'active');
BEGIN
  SELECT au.id
  INTO v_admin_id
  FROM public.admin_sessions s
  JOIN public.admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  IF v_status NOT IN ('active', 'trialing', 'canceled', 'expired') THEN
    RAISE EXCEPTION 'Invalid subscription status';
  END IF;

  SELECT id, slug
  INTO v_tier_id, v_slug
  FROM public.membership_tiers
  WHERE slug = lower(trim(p_tier_slug))
    AND is_active = true;

  IF v_tier_id IS NULL THEN
    RAISE EXCEPTION 'Tier not found';
  END IF;

  INSERT INTO public.user_subscriptions (
    user_id,
    tier_id,
    status,
    subscription_starts_at,
    subscription_ends_at,
    auto_renew,
    payment_method,
    updated_at
  )
  VALUES (
    p_user_id,
    v_tier_id,
    v_status,
    now(),
    NULL::timestamptz,
    false,
    'admin',
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    tier_id = EXCLUDED.tier_id,
    status = EXCLUDED.status,
    subscription_starts_at = CASE
      WHEN v_slug = 'lifetime' THEN now()
      ELSE public.user_subscriptions.subscription_starts_at
    END,
    subscription_ends_at = CASE
      WHEN v_slug = 'lifetime' THEN NULL::timestamptz
      ELSE public.user_subscriptions.subscription_ends_at
    END,
    auto_renew = CASE
      WHEN v_slug = 'lifetime' THEN false
      ELSE public.user_subscriptions.auto_renew
    END,
    payment_method = CASE
      WHEN v_slug = 'lifetime' THEN 'admin'
      ELSE public.user_subscriptions.payment_method
    END,
    updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'tier_slug', v_slug,
    'lifetime', v_slug = 'lifetime'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_upsert_user_subscription(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_upsert_user_subscription(text, uuid, text, text) TO anon, authenticated;