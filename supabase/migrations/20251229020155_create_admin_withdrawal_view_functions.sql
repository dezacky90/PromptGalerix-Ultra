/*
  # Create Admin Withdrawal View Functions

  1. New Functions
    - `admin_get_contributor_withdrawals` - Fetch all contributor withdrawal requests
    - `admin_get_affiliate_withdrawals` - Fetch all affiliate withdrawal requests

  2. Security
    - Verify admin session token before returning data
    - SECURITY DEFINER to bypass RLS

  3. Important Notes
    - These functions allow admins to view withdrawal requests
    - Include user profile data in response
*/

-- Function to get all contributor withdrawal requests for admin
CREATE OR REPLACE FUNCTION admin_get_contributor_withdrawals(
  p_session_token TEXT
)
RETURNS TABLE (
  id UUID,
  contributor_id UUID,
  amount DECIMAL,
  status TEXT,
  payment_method TEXT,
  account_details TEXT,
  notes TEXT,
  admin_notes TEXT,
  processed_by UUID,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  user_email TEXT,
  user_name TEXT,
  bank_name TEXT,
  bank_account_number TEXT,
  bank_account_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  -- Return all contributor withdrawal requests with user details
  RETURN QUERY
  SELECT
    cwr.id,
    cwr.contributor_id,
    cwr.amount,
    cwr.status,
    cwr.payment_method,
    cwr.account_details,
    cwr.notes,
    cwr.admin_notes,
    cwr.processed_by,
    cwr.processed_at,
    cwr.created_at,
    COALESCE(up.email, 'Unknown') as user_email,
    COALESCE(up.full_name, 'Unknown User') as user_name,
    COALESCE(up.bank_name, '') as bank_name,
    COALESCE(up.bank_account_number, '') as bank_account_number,
    COALESCE(up.bank_account_name, '') as bank_account_name
  FROM contributor_withdrawal_requests cwr
  LEFT JOIN user_profiles up ON up.id = cwr.contributor_id
  ORDER BY cwr.created_at DESC;
END;
$$;

-- Function to get all affiliate withdrawal requests for admin
CREATE OR REPLACE FUNCTION admin_get_affiliate_withdrawals(
  p_session_token TEXT
)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  amount DECIMAL,
  status TEXT,
  payment_method TEXT,
  payment_details JSONB,
  admin_notes TEXT,
  transaction_id TEXT,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  user_email TEXT,
  user_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  -- Return all affiliate withdrawal requests with user details
  RETURN QUERY
  SELECT
    wr.id,
    wr.user_id,
    wr.amount,
    wr.status,
    wr.payment_method,
    wr.payment_details,
    wr.admin_notes,
    wr.transaction_id,
    wr.processed_at,
    wr.created_at,
    COALESCE(up.email, 'Unknown') as user_email,
    COALESCE(up.full_name, 'Unknown User') as user_name
  FROM withdrawal_requests wr
  LEFT JOIN user_profiles up ON up.id = wr.user_id
  ORDER BY wr.created_at DESC;
END;
$$;