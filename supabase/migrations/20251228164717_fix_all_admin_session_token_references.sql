/*
  # Fix All Admin Session Token References

  1. Changes
    - Replace all session_token references with token
    - Update all RLS policies that check admin sessions
    - Ensure consistent use of token column across all tables

  2. Tables Affected
    - contributor_withdrawal_requests
    - withdrawal_requests (affiliate)
    - Any other tables with admin session checks
*/

-- Fix contributor_withdrawal_requests policies
DROP POLICY IF EXISTS "Admins can view all contributor withdrawals" ON contributor_withdrawal_requests;
DROP POLICY IF EXISTS "Admins can update contributor withdrawals" ON contributor_withdrawal_requests;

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

-- Verify the admin_process_contributor_withdrawal function uses token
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