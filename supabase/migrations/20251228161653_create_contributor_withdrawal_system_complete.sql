/*
  # Create Contributor Withdrawal Request System

  1. New Tables
    - `contributor_withdrawal_requests`
      - `id` (uuid, primary key)
      - `contributor_id` (uuid, references user_profiles)
      - `amount` (decimal) - Amount requested for withdrawal
      - `status` (text) - pending, approved, rejected, completed
      - `payment_method` (text) - Bank transfer, e-wallet, etc
      - `account_details` (text) - Account number, email, etc
      - `notes` (text) - Contributor's notes
      - `admin_notes` (text) - Admin's notes when processing
      - `processed_by` (uuid, references admin_users) - Admin who processed
      - `processed_at` (timestamptz)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on `contributor_withdrawal_requests` table
    - Contributors can insert their own requests and view their own
    - Admins can view and update all requests

  3. Important Notes
    - Minimum withdrawal amount is RM50
    - Only paid earnings can be withdrawn
    - Track all withdrawal history for transparency
*/

-- Create withdrawal requests table
CREATE TABLE IF NOT EXISTS contributor_withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contributor_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 50.00),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  payment_method TEXT NOT NULL,
  account_details TEXT NOT NULL,
  notes TEXT,
  admin_notes TEXT,
  processed_by UUID REFERENCES admin_users(id),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_contributor_withdrawal_contributor ON contributor_withdrawal_requests(contributor_id);
CREATE INDEX IF NOT EXISTS idx_contributor_withdrawal_status ON contributor_withdrawal_requests(status);
CREATE INDEX IF NOT EXISTS idx_contributor_withdrawal_created ON contributor_withdrawal_requests(created_at DESC);

-- Enable RLS
ALTER TABLE contributor_withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- Policy: Contributors can view their own withdrawal requests
CREATE POLICY "Contributors can view own withdrawals"
  ON contributor_withdrawal_requests
  FOR SELECT
  TO authenticated
  USING (contributor_id = auth.uid());

-- Policy: Contributors can insert their own withdrawal requests
CREATE POLICY "Contributors can create withdrawal requests"
  ON contributor_withdrawal_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (contributor_id = auth.uid());

-- Policy: Admins can view all withdrawal requests (using token column)
CREATE POLICY "Admins can view all contributor withdrawals"
  ON contributor_withdrawal_requests
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  );

-- Policy: Admins can update withdrawal requests (using token column)
CREATE POLICY "Admins can update contributor withdrawals"
  ON contributor_withdrawal_requests
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND admin_sessions.expires_at > NOW()
    )
  );

-- Function to submit contributor withdrawal request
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
  v_available_balance DECIMAL;
  v_request_id UUID;
  v_result JSON;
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

  -- Calculate available balance (paid earnings only)
  SELECT COALESCE(SUM(earning_amount), 0) INTO v_available_balance
  FROM contributor_submissions
  WHERE contributor_id = v_contributor_id
    AND status = 'approved'
    AND payment_status = 'paid';

  -- Check if user has sufficient balance
  IF v_available_balance < p_amount THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Insufficient balance. Available: RM' || v_available_balance::TEXT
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
    'message', 'Withdrawal request submitted successfully',
    'request_id', v_request_id
  );

  RETURN v_result;
END;
$$;

-- Function for admin to process contributor withdrawal request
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

  -- Update withdrawal request
  UPDATE contributor_withdrawal_requests
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    processed_by = v_admin_id,
    processed_at = NOW()
  WHERE id = p_request_id;

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Withdrawal request not found'
    );
  END IF;

  v_result := json_build_object(
    'success', true,
    'message', 'Withdrawal request processed successfully'
  );

  RETURN v_result;
END;
$$;