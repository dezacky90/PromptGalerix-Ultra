/*
  # Create Affiliate Withdrawal System

  1. New Tables
    - `affiliate_withdrawal_requests`
      - `id` (uuid, primary key)
      - `affiliate_id` (uuid, references auth.users)
      - `amount` (numeric, minimum 50)
      - `status` (text: pending, approved, rejected, completed)
      - `payment_method` (text)
      - `bank_name` (text)
      - `bank_account_number` (text)
      - `bank_account_name` (text)
      - `notes` (text, optional)
      - `admin_notes` (text, optional)
      - `processed_by` (uuid, references admin_users)
      - `processed_at` (timestamptz)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on affiliate_withdrawal_requests table
    - Add policies for affiliates to create and view own requests
    - Add policies for admins to view and update all requests

  3. Functions
    - submit_affiliate_withdrawal_request: For affiliates to submit withdrawal requests
*/

-- Create affiliate_withdrawal_requests table
CREATE TABLE IF NOT EXISTS affiliate_withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL CHECK (amount >= 50.00),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_name TEXT,
  notes TEXT,
  admin_notes TEXT,
  processed_by UUID REFERENCES admin_users(id),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS
ALTER TABLE affiliate_withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Affiliates can view own withdrawals" ON affiliate_withdrawal_requests;
DROP POLICY IF EXISTS "Affiliates can create withdrawal requests" ON affiliate_withdrawal_requests;
DROP POLICY IF EXISTS "Admins can view all affiliate withdrawals" ON affiliate_withdrawal_requests;
DROP POLICY IF EXISTS "Admins can update affiliate withdrawals" ON affiliate_withdrawal_requests;

-- Policy: Affiliates can view own withdrawal requests
CREATE POLICY "Affiliates can view own withdrawals"
  ON affiliate_withdrawal_requests
  FOR SELECT
  TO authenticated
  USING (affiliate_id = auth.uid());

-- Policy: Affiliates can create withdrawal requests
CREATE POLICY "Affiliates can create withdrawal requests"
  ON affiliate_withdrawal_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (affiliate_id = auth.uid());

-- Policy: Admins can view all withdrawal requests
CREATE POLICY "Admins can view all affiliate withdrawals"
  ON affiliate_withdrawal_requests
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = (current_setting('request.headers', true)::json->>'x-admin-session')
      AND admin_sessions.expires_at > now()
    )
  );

-- Policy: Admins can update withdrawal requests
CREATE POLICY "Admins can update affiliate withdrawals"
  ON affiliate_withdrawal_requests
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = (current_setting('request.headers', true)::json->>'x-admin-session')
      AND admin_sessions.expires_at > now()
    )
  );

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_affiliate_withdrawal_requests_affiliate_id 
  ON affiliate_withdrawal_requests(affiliate_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_withdrawal_requests_status 
  ON affiliate_withdrawal_requests(status);

-- Function: Submit affiliate withdrawal request
CREATE OR REPLACE FUNCTION submit_affiliate_withdrawal_request(
  p_amount NUMERIC,
  p_payment_method TEXT,
  p_bank_name TEXT,
  p_bank_account_number TEXT,
  p_bank_account_name TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_affiliate_id UUID;
  v_pending_balance DECIMAL;
  v_request_id UUID;
  v_existing_pending_withdrawal DECIMAL;
BEGIN
  v_affiliate_id := auth.uid();

  IF v_affiliate_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'User not authenticated'
    );
  END IF;

  IF p_amount < 50.00 THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Minimum withdrawal amount is RM50.00'
    );
  END IF;

  SELECT COALESCE(pending_earnings, 0) INTO v_pending_balance
  FROM affiliate_profiles
  WHERE user_id = v_affiliate_id;

  IF v_pending_balance IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Affiliate profile not found'
    );
  END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_existing_pending_withdrawal
  FROM affiliate_withdrawal_requests
  WHERE affiliate_id = v_affiliate_id
  AND status = 'pending';

  IF (v_pending_balance - v_existing_pending_withdrawal) < p_amount THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Insufficient balance. Available: RM' || (v_pending_balance - v_existing_pending_withdrawal)::TEXT
    );
  END IF;

  INSERT INTO affiliate_withdrawal_requests (
    affiliate_id,
    amount,
    payment_method,
    bank_name,
    bank_account_number,
    bank_account_name,
    notes
  ) VALUES (
    v_affiliate_id,
    p_amount,
    p_payment_method,
    p_bank_name,
    p_bank_account_number,
    p_bank_account_name,
    p_notes
  ) RETURNING id INTO v_request_id;

  RETURN json_build_object(
    'success', true,
    'message', 'Withdrawal request submitted successfully. Admin will review your request.',
    'request_id', v_request_id
  );
END;
$$;

-- Drop and recreate admin function
DROP FUNCTION IF EXISTS admin_get_affiliate_withdrawals(TEXT);

CREATE FUNCTION admin_get_affiliate_withdrawals(p_session_token TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_result JSON;
BEGIN
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RETURN json_build_object('error', 'Invalid or expired admin session');
  END IF;

  SELECT json_agg(row_to_json(t))
  INTO v_result
  FROM (
    SELECT 
      awr.id,
      awr.affiliate_id as user_id,
      awr.amount,
      awr.status,
      awr.payment_method,
      awr.bank_name,
      awr.bank_account_number,
      awr.bank_account_name,
      awr.notes,
      awr.admin_notes,
      awr.processed_at,
      awr.created_at,
      json_build_object(
        'bank_name', awr.bank_name,
        'bank_account_number', awr.bank_account_number,
        'bank_account_name', awr.bank_account_name
      ) as payment_details,
      up.full_name as user_name,
      up.email as user_email
    FROM affiliate_withdrawal_requests awr
    LEFT JOIN user_profiles up ON up.id = awr.affiliate_id
    ORDER BY awr.created_at DESC
  ) t;

  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- Drop and recreate admin process function
DROP FUNCTION IF EXISTS admin_process_withdrawal(UUID, TEXT, TEXT, TEXT, TEXT);

CREATE FUNCTION admin_process_withdrawal(
  p_request_id UUID,
  p_status TEXT,
  p_admin_notes TEXT DEFAULT NULL,
  p_transaction_id TEXT DEFAULT NULL,
  p_session_token TEXT DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_affiliate_id UUID;
  v_amount DECIMAL;
  v_current_status TEXT;
BEGIN
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  SELECT affiliate_id, amount, status 
  INTO v_affiliate_id, v_amount, v_current_status
  FROM affiliate_withdrawal_requests
  WHERE id = p_request_id;

  IF v_affiliate_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Withdrawal request not found');
  END IF;

  IF v_current_status != 'pending' THEN
    RETURN json_build_object('success', false, 'error', 'Request has already been processed');
  END IF;

  UPDATE affiliate_withdrawal_requests
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    processed_by = v_admin_id,
    processed_at = now()
  WHERE id = p_request_id;

  IF p_status = 'completed' OR p_status = 'paid' THEN
    UPDATE affiliate_profiles
    SET 
      pending_earnings = pending_earnings - v_amount,
      paid_earnings = paid_earnings + v_amount,
      updated_at = now()
    WHERE user_id = v_affiliate_id;
  END IF;

  RETURN json_build_object(
    'success', true,
    'message', 'Withdrawal request processed successfully'
  );
END;
$$;
