/*
  # Fix Affiliate Withdrawal RLS Policies

  1. Changes
    - Update RLS policies to use token-based admin session check
    - Align with contributor withdrawal system approach
    - Use proper admin session validation

  2. Security
    - Admin access verified via session token
    - More secure and consistent approach
*/

-- Drop existing admin policies
DROP POLICY IF EXISTS "Admins can view all withdrawal requests" ON withdrawal_requests;
DROP POLICY IF EXISTS "Admins can update withdrawal requests" ON withdrawal_requests;

-- Recreate with token-based check
CREATE POLICY "Admins can view all withdrawal requests"
  ON withdrawal_requests FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  );

CREATE POLICY "Admins can update withdrawal requests"
  ON withdrawal_requests FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  );

-- Update admin_process_withdrawal function to use token
CREATE OR REPLACE FUNCTION admin_process_withdrawal(
  p_request_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_transaction_id text DEFAULT NULL,
  p_session_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_request withdrawal_requests%ROWTYPE;
  v_affiliate_profile affiliate_profiles%ROWTYPE;
BEGIN
  -- Verify admin session using token
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin authentication required');
  END IF;

  -- Get withdrawal request
  SELECT * INTO v_request
  FROM withdrawal_requests
  WHERE id = p_request_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Withdrawal request not found');
  END IF;

  -- Check if already processed
  IF v_request.status != 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Request already processed');
  END IF;

  -- Get affiliate profile
  SELECT * INTO v_affiliate_profile
  FROM affiliate_profiles
  WHERE user_id = v_request.user_id;

  -- Update withdrawal request
  UPDATE withdrawal_requests
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    processed_by = v_admin_id,
    processed_at = NOW(),
    transaction_id = p_transaction_id,
    updated_at = NOW()
  WHERE id = p_request_id;

  -- If approved/paid, update affiliate profile earnings
  IF p_status IN ('approved', 'paid') THEN
    UPDATE affiliate_profiles
    SET 
      pending_earnings = pending_earnings - v_request.amount,
      paid_earnings = paid_earnings + v_request.amount,
      updated_at = NOW()
    WHERE user_id = v_request.user_id;

    -- Mark related referrals as paid
    UPDATE affiliate_referrals
    SET 
      commission_paid = true,
      payout_date = NOW(),
      updated_at = NOW()
    WHERE referrer_id = v_request.user_id
    AND commission_paid = false
    AND commission_amount > 0;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Withdrawal request processed successfully'
  );
END;
$$;