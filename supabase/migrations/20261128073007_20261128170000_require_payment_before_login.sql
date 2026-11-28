/*
# Require completed payment before paid-plan login

1. Purpose
- Prevents a newly registered paid-plan customer from logging in before Stripe confirms payment.
- Keeps the existing free-account flow unchanged.

2. Functions
- `mark_user_payment_pending(text)`: authenticated users can mark their own newly created profile as pending before checkout.
- `approve_paid_customer(text)`: the Stripe webhook uses the Stripe customer ID to approve the matching user after a confirmed payment.

3. Security
- The pending function is restricted to the authenticated user and validates that the selected tier is an active paid tier.
- The approval function is `SECURITY DEFINER`, revoked from PUBLIC, anon, and authenticated, and granted only to `service_role` for webhook execution.
- No tables, columns, or existing records are deleted.

4. Important behavior
- Paid registration creates the profile but changes its status to `pending` before redirecting to Stripe.
- Login continues to reject pending profiles.
- A successful Stripe webhook changes the profile to `approved`, after which login is allowed.
*/

CREATE OR REPLACE FUNCTION public.mark_user_payment_pending(p_tier_slug text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier_exists boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.membership_tiers
    WHERE slug = p_tier_slug
      AND is_active = true
      AND COALESCE(price_myr, 0) > 0
      AND COALESCE(admin_only, false) = false
      AND COALESCE(is_sold_out, false) = false
  ) INTO v_tier_exists;

  IF NOT v_tier_exists THEN
    RAISE EXCEPTION 'Paid plan is not available';
  END IF;

  UPDATE public.user_profiles
  SET status = 'pending',
      rejection_reason = 'Payment required for selected plan',
      approved_at = NULL,
      approved_by = NULL,
      rejected_at = NULL
  WHERE id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_user_payment_pending(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_user_payment_pending(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_paid_customer(p_customer_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.user_profiles up
  SET status = 'approved',
      approved_at = COALESCE(up.approved_at, now()),
      rejection_reason = NULL,
      rejected_at = NULL
  FROM public.stripe_customers sc
  WHERE sc.customer_id = p_customer_id
    AND sc.user_id = up.id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_paid_customer(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_paid_customer(text) TO service_role;