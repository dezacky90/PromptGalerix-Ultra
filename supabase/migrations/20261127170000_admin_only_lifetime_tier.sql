/*
  # Lifetime plan (admin only)

  1. membership_tiers.admin_only
     - New flag. Admin-only plans are hidden from the public pricing pages and
       cannot be bought through Stripe; only an admin can give them to a user.

  2. Lifetime plan
     - Reuses the existing `lifetime` tier (creates it if missing).
     - Unlimited saves / uploads / storage and unlimited prompt copies.
     - admin_only = true, active, not sold out, no Stripe price.

  3. Access fixes
     - Locked prompts and user_has_premium_access() now include every paid tier
       (basic, premium, lifetime, yearly, company), not only basic / premium.

  4. admin_upsert_user_subscription
     - Changing a user's plan also makes the subscription active again.
     - Lifetime never expires and never auto-renews.
*/

-- 1. Flag
ALTER TABLE membership_tiers ADD COLUMN IF NOT EXISTS admin_only boolean NOT NULL DEFAULT false;

-- 2. Lifetime tier
INSERT INTO membership_tiers (name, slug, price_myr, save_limit, upload_limit, storage_mb, description, features, is_active, stripe_payment_mode, stripe_price_id)
SELECT 'Lifetime', 'lifetime', 0, NULL, NULL, NULL,
       'Akses seumur hidup, diberi oleh admin',
       '["Copy prompt tanpa had", "Semua prompt premium", "Tanpa had simpan", "Kelas video penuh", "Akses seumur hidup"]'::jsonb,
       true, 'payment', NULL
WHERE NOT EXISTS (SELECT 1 FROM membership_tiers WHERE slug = 'lifetime');

UPDATE membership_tiers
SET name = 'Lifetime',
    description = 'Akses seumur hidup, diberi oleh admin',
    save_limit = NULL,
    upload_limit = NULL,
    storage_mb = NULL,
    is_active = true,
    is_sold_out = false,
    admin_only = true,
    stripe_price_id = NULL,
    display_order = 900,
    updated_at = now()
WHERE slug = 'lifetime';

-- 3. Locked prompts visible to every paid tier
DROP POLICY IF EXISTS "Prompts visible based on membership tier" ON prompts;
CREATE POLICY "Prompts visible based on membership tier"
  ON prompts
  FOR SELECT
  TO public
  USING (
    (is_locked = false)
    OR (
      auth.uid() IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM user_subscriptions us
        JOIN membership_tiers mt ON us.tier_id = mt.id
        WHERE us.user_id = auth.uid()
          AND us.status = 'active'
          AND mt.slug IN ('basic', 'premium', 'lifetime', 'yearly', 'company')
      )
    )
    OR EXISTS (SELECT 1 FROM admin_users WHERE admin_users.id = auth.uid())
  );

CREATE OR REPLACE FUNCTION user_has_premium_access(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier_slug text;
BEGIN
  SELECT mt.slug INTO v_tier_slug
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
    AND us.status = 'active'
  LIMIT 1;

  RETURN v_tier_slug IN ('basic', 'premium', 'lifetime', 'yearly', 'company');
END;
$$;

-- 4. Admin plan change
CREATE OR REPLACE FUNCTION admin_upsert_user_subscription(
  p_admin_token text,
  p_user_id uuid,
  p_tier_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_subscription_id uuid;
  v_slug text;
  v_lifetime boolean;
BEGIN
  v_admin_id := validate_admin_session(p_admin_token);

  SELECT slug INTO v_slug FROM membership_tiers WHERE id = p_tier_id;
  IF v_slug IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Plan not found');
  END IF;
  v_lifetime := v_slug = 'lifetime';

  SELECT id INTO v_subscription_id FROM user_subscriptions WHERE user_id = p_user_id;

  IF v_subscription_id IS NOT NULL THEN
    UPDATE user_subscriptions
    SET tier_id = p_tier_id,
        status = 'active',
        subscription_starts_at = CASE WHEN v_lifetime THEN now() ELSE subscription_starts_at END,
        subscription_ends_at = CASE WHEN v_lifetime THEN NULL ELSE subscription_ends_at END,
        auto_renew = CASE WHEN v_lifetime THEN false ELSE auto_renew END,
        payment_method = CASE WHEN v_lifetime THEN 'admin' ELSE payment_method END,
        updated_at = now()
    WHERE id = v_subscription_id;

    RETURN json_build_object('success', true, 'message', 'Subscription updated successfully',
                             'action', 'updated', 'subscription_id', v_subscription_id);
  END IF;

  INSERT INTO user_subscriptions (user_id, tier_id, status, subscription_starts_at, subscription_ends_at, auto_renew, payment_method, created_at, updated_at)
  VALUES (p_user_id, p_tier_id, 'active', now(), NULL, NOT v_lifetime, CASE WHEN v_lifetime THEN 'admin' ELSE NULL END, now(), now())
  RETURNING id INTO v_subscription_id;

  RETURN json_build_object('success', true, 'message', 'Subscription created successfully',
                           'action', 'created', 'subscription_id', v_subscription_id);
END;
$$;
