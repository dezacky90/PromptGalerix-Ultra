/*
  # Fix Contributor Withdrawal to Allow Pending Earnings

  1. Changes
    - Update submit_contributor_withdrawal_request function
    - Allow withdrawal from pending_earnings instead of only paid_earnings
    - Admin will review and approve withdrawal requests

  2. Important Notes
    - Users can now request withdrawal from pending payment
    - Admin reviews and approves the request
    - This provides better user experience and cash flow
*/

-- Update function to allow withdrawal from pending earnings
CREATE OR REPLACE FUNCTION submit_contributor_withdrawal_request(
  p_amount DECIMAL,
  p_payment_method TEXT,
  p_account_details TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contributor_id UUID;
  v_pending_balance DECIMAL;
  v_request_id UUID;
  v_result JSON;
  v_existing_pending_withdrawal DECIMAL;
BEGIN
  -- Get contributor ID
  v_contributor_id := auth.uid();

  IF v_contributor_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'User not authenticated'
    );
  END IF;

  -- Check minimum withdrawal amount
  IF p_amount < 50.00 THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Minimum withdrawal amount is RM50.00'
    );
  END IF;

  -- Get pending earnings from contributor profile
  SELECT COALESCE(pending_earnings, 0) INTO v_pending_balance
  FROM contributor_profiles
  WHERE user_id = v_contributor_id;

  IF v_pending_balance IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Contributor profile not found'
    );
  END IF;

  -- Check for existing pending withdrawal requests
  SELECT COALESCE(SUM(amount), 0) INTO v_existing_pending_withdrawal
  FROM contributor_withdrawal_requests
  WHERE contributor_id = v_contributor_id
    AND status = 'pending';

  -- Check if user has sufficient balance (pending - already requested)
  IF (v_pending_balance - v_existing_pending_withdrawal) < p_amount THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Insufficient balance. Available: RM' || (v_pending_balance - v_existing_pending_withdrawal)::TEXT || '. You have RM' || v_existing_pending_withdrawal::TEXT || ' in pending withdrawal requests.'
    );
  END IF;

  -- Insert withdrawal request
  INSERT INTO contributor_withdrawal_requests (
    contributor_id,
    amount,
    payment_method,
    account_details,
    notes
  ) VALUES (
    v_contributor_id,
    p_amount,
    p_payment_method,
    p_account_details,
    p_notes
  ) RETURNING id INTO v_request_id;

  v_result := json_build_object(
    'success', true,
    'message', 'Withdrawal request submitted successfully. Admin will review your request.',
    'request_id', v_request_id
  );

  RETURN v_result;
END;
$$;

-- Update admin process function to move earnings from pending to paid when completed
CREATE OR REPLACE FUNCTION admin_process_contributor_withdrawal(
  p_request_id UUID,
  p_status TEXT,
  p_admin_notes TEXT DEFAULT NULL,
  p_session_token TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_contributor_id UUID;
  v_amount DECIMAL;
  v_result JSON;
BEGIN
  -- Verify admin session (using token column)
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Validate status
  IF p_status NOT IN ('approved', 'rejected', 'completed') THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Invalid status. Must be approved, rejected, or completed'
    );
  END IF;

  -- Get withdrawal request details
  SELECT contributor_id, amount INTO v_contributor_id, v_amount
  FROM contributor_withdrawal_requests
  WHERE id = p_request_id;

  IF v_contributor_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Withdrawal request not found'
    );
  END IF;

  -- Update withdrawal request
  UPDATE contributor_withdrawal_requests
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    processed_by = v_admin_id,
    processed_at = NOW()
  WHERE id = p_request_id;

  -- If completed, move from pending_earnings to paid_earnings
  IF p_status = 'completed' THEN
    UPDATE contributor_profiles
    SET 
      pending_earnings = pending_earnings - v_amount,
      paid_earnings = paid_earnings + v_amount
    WHERE user_id = v_contributor_id;
  END IF;

  v_result := json_build_object(
    'success', true,
    'message', 'Withdrawal request processed successfully'
  );

  RETURN v_result;
END;
$$;
