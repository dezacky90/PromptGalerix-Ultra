/*
# Fix admin session column in the Lifetime assignment function

1. Purpose
- Repairs the admin "Tukar pakej" flow that failed with "column s.session_token does not exist".
- The custom admin session table stores its token in `admin_sessions.token`, not `session_token`.
- Re-applies with the SAME logical change set as the original migration so the fix replaces it.

2. Membership data (idempotent, unchanged from the original migration)
- Adds `membership_tiers.admin_only boolean NOT NULL DEFAULT false` if missing.
- Inserts or updates the `lifetime` tier: price 0, no limits, no Stripe price,
  `admin_only = true`, active, display order 900 (after all public packages).

3. Function `admin_upsert_user_subscription(p_session_token, p_user_id, p_tier_slug, p_status)`
- SECURITY DEFINER, fixed `public` search path.
- Validates the admin session against `admin_sessions.token` (CORRECTED), `expires_at > now()`,
  and an active `admin_users` row; rejects invalid or expired sessions.
- Validates status against ('active','trialing','canceled','expired').
- Resolves the tier by slug among active tiers only.
- Upserts one `user_subscriptions` row per user (unique on user_id).
- Lifetime semantics: ends_at NULL, auto_renew false, payment_method 'admin', starts_at now().
- Returns jsonb { success, tier_slug, lifetime }.

4. Security
- EXECUTE revoked from PUBLIC; granted to anon + authenticated because the browser client
  is unauthenticated; the admin authorization is enforced inside the function itself,
  never from parameters supplied by the caller.
*/

ALTER TABLE public.membership_tiers
  ADD COLUMN IF NOT EXISTS admin_only boolean NOT NULL DEFAULT false;

INSERT INTO public.membership_tiers (
  name,
  slug,
  price_myr,
  save_limit,
  upload_limit,
  storage_mb,
  description,
  features,
  is_active,
  stripe_payment_mode,
  stripe_price_id,
  display_order,
  is_sold_out,
  admin_only
)
SELECT
  'Lifetime',
  'lifetime',
  0,
  NULL,
  NULL,
  NULL,
  'Akses penuh seumur hidup, diberi oleh admin',
  '["Akses semua prompt premium", "Copy prompt tanpa had", "Kegemaran", "Program Affiliate & Contributor", "Kelas Mastery penuh", "Akses seumur hidup"]'::jsonb,
  true,
  'payment',
  NULL,
  900,
  false,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.membership_tiers WHERE slug = 'lifetime'
);

UPDATE public.membership_tiers
SET
  name = 'Lifetime',
  price_myr = 0,
  save_limit = NULL,
  upload_limit = NULL,
  storage_mb = NULL,
  description = 'Akses penuh seumur hidup, diberi oleh admin',
  features = '["Akses semua prompt premium", "Copy prompt tanpa had", "Kegemaran", "Program Affiliate & Contributor", "Kelas Mastery penuh", "Akses seumur hidup"]'::jsonb,
  is_active = true,
  stripe_payment_mode = 'payment',
  stripe_price_id = NULL,
  display_order = 900,
  is_sold_out = false,
  admin_only = true
WHERE slug = 'lifetime';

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
    CASE WHEN v_slug = 'lifetime' THEN NULL ELSE NULL END,
    CASE WHEN v_slug = 'lifetime' THEN false ELSE false END,
    CASE WHEN v_slug = 'lifetime' THEN 'admin' ELSE 'admin' END,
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
      WHEN v_slug = 'lifetime' THEN NULL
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