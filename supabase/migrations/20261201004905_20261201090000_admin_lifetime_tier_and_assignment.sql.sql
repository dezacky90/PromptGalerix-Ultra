/*
# Add the admin-only Lifetime membership package

1. Purpose
- Adds the special Lifetime package requested for administrator-assigned upgrades.
- Keeps Lifetime out of public pricing and Stripe purchase flows.
- Allows an administrator to upgrade a Free user immediately with full premium-level access.

2. Membership data
- Adds or updates `membership_tiers.slug = lifetime`.
- Lifetime has no save, upload, or storage limits and does not have a Stripe price.
- Lifetime is marked `admin_only = true`, active, and placed after public packages.

3. Subscription behavior
- Lifetime assignments are active immediately.
- Lifetime subscriptions never expire, never auto-renew, and are marked as granted by an admin.
- Existing user subscription rows are updated instead of duplicated.

4. Security
- The assignment function validates the supplied administrator session against active `admin_users` and `admin_sessions` records.
- Invalid or expired admin sessions are rejected by the database.
- The function runs with a fixed `public` search path and is callable through the anon-key client only because the custom admin session check is enforced inside the function.
- No user-facing role or permission is accepted from the browser as an authorization decision.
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
  WHERE s.session_token = p_session_token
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
