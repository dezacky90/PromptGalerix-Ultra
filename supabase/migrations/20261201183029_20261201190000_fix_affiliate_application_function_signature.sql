/*
# Repair the affiliate application function

1. Purpose
- Aligns the database function with the affiliate application form currently used by the app.
- The form can now submit its reason, website, social media links, and audience size without a schema-cache error.

2. Function signatures
- Adds `public.apply_for_affiliate_role(text, text, jsonb, text)` for the current form fields.
- Keeps the older three-text-parameter signature working as a secure compatibility path.
- Both signatures return a JSON result with `success` and a user-safe message.

3. Server-side checks
- Requires an authenticated account.
- Prevents users who already have an active affiliate role from applying again.
- Prevents duplicate pending or approved affiliate applications.
- Requires an active non-Free membership before creating an application.
- Stores social links and audience size in the existing `social_proof` JSON column.

4. Security
- Uses the authenticated session identity via `auth.uid()` rather than a caller-supplied user ID.
- Uses `SECURITY DEFINER` with a fixed `search_path` only for the protected insert and checks.
- Revokes execution from anonymous callers and the default PUBLIC grant; authenticated users may call the function.
- Error responses do not expose database internals.

5. Data safety
- Does not delete or modify existing applications, users, memberships, or affiliate balances.
- Existing application records remain unchanged.
*/

CREATE OR REPLACE FUNCTION public.apply_for_affiliate_role(
  p_reason text,
  p_website text DEFAULT NULL,
  p_social_media jsonb DEFAULT '{}'::jsonb,
  p_audience_size text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_has_affiliate_role boolean;
  v_has_existing_application boolean;
  v_has_paid_membership boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sila log masuk untuk memohon sebagai affiliate.');
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 OR length(p_reason) > 5000 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sila berikan sebab permohonan yang sah.');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM user_roles
    WHERE user_id = v_user_id
      AND role = 'affiliate'
      AND is_active = true
  ) INTO v_has_affiliate_role;

  IF v_has_affiliate_role THEN
    RETURN jsonb_build_object('success', false, 'error', 'Anda sudah menjadi affiliate.');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM role_applications
    WHERE user_id = v_user_id
      AND requested_role = 'affiliate'
      AND application_status IN ('pending', 'approved')
  ) INTO v_has_existing_application;

  IF v_has_existing_application THEN
    RETURN jsonb_build_object('success', false, 'error', 'Anda sudah mempunyai permohonan affiliate yang sedang diproses.');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM user_subscriptions us
    JOIN membership_tiers mt ON mt.id = us.tier_id
    WHERE us.user_id = v_user_id
      AND us.status = 'active'
      AND lower(trim(mt.name)) <> 'free'
  ) INTO v_has_paid_membership;

  IF NOT v_has_paid_membership THEN
    RETURN jsonb_build_object('success', false, 'error', 'Anda perlu mempunyai pakej berbayar untuk memohon sebagai affiliate.');
  END IF;

  INSERT INTO role_applications (
    user_id,
    requested_role,
    application_status,
    justification,
    portfolio_url,
    social_proof
  ) VALUES (
    v_user_id,
    'affiliate',
    'pending',
    trim(p_reason),
    NULLIF(trim(coalesce(p_website, '')), ''),
    jsonb_build_object(
      'social_media', CASE WHEN jsonb_typeof(coalesce(p_social_media, '{}'::jsonb)) = 'object' THEN p_social_media ELSE '{}'::jsonb END,
      'audience_size', NULLIF(trim(coalesce(p_audience_size, '')), '')
    )
  );

  RETURN jsonb_build_object('success', true, 'message', 'Permohonan affiliate berjaya dihantar.');
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permohonan affiliate anda sudah wujud.');
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permohonan affiliate tidak dapat dihantar sekarang.');
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_for_affiliate_role(
  p_justification text,
  p_experience text DEFAULT NULL,
  p_portfolio_url text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN public.apply_for_affiliate_role(
    p_reason := p_justification,
    p_website := p_portfolio_url,
    p_social_media := '{}'::jsonb,
    p_audience_size := p_experience
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.apply_for_affiliate_role(text, text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_for_affiliate_role(text, text, jsonb, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.apply_for_affiliate_role(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_for_affiliate_role(text, text, text) TO authenticated;