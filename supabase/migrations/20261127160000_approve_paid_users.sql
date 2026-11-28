/*
  # Approve accounts automatically once they pay

  New sign-ups start as `pending` and cannot log in until approved. Visitors who pick
  a paid plan pay first (checkout right after sign-up), so the Stripe webhook calls
  this function after a successful payment to approve the account straight away.

  - Only `pending` accounts are approved; `rejected` accounts are left alone.
  - Callable by the service role only (used from the stripe-webhook edge function).
*/
CREATE OR REPLACE FUNCTION approve_paid_customer(p_customer_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE user_profiles up
  SET status = 'approved',
      approved_at = COALESCE(up.approved_at, now())
  FROM stripe_customers sc
  WHERE sc.customer_id = p_customer_id
    AND sc.deleted_at IS NULL
    AND up.id = sc.user_id
    AND up.status = 'pending';
END;
$$;

REVOKE ALL ON FUNCTION approve_paid_customer(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION approve_paid_customer(text) TO service_role;
