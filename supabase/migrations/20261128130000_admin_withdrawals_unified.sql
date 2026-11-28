/*
  # Withdrawals: one list and one action for affiliate + contributor payouts

  - admin_get_withdrawals(token): every affiliate and contributor withdrawal request,
    with the person's name, email, phone and bank details (from the request, or their
    profile when the request has none). 'paid' is reported as 'completed'.
  - admin_process_withdrawal(token, kind, id, status, notes):
      pending  -> approved | rejected | completed
      approved -> completed | rejected
      completed / rejected are final (cannot be processed twice).
    'completed' moves the amount from pending to paid earnings.
  Both use admin_sessions, like the rest of the admin panel.
*/

CREATE OR REPLACE FUNCTION admin_get_withdrawals(p_session_token text)
RETURNS TABLE (
  id uuid,
  kind text,
  user_id uuid,
  user_name text,
  user_email text,
  user_phone text,
  amount numeric,
  status text,
  payment_method text,
  bank_name text,
  bank_account_number text,
  bank_account_name text,
  account_details text,
  notes text,
  admin_notes text,
  created_at timestamptz,
  processed_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_sessions s WHERE s.token = p_session_token AND s.expires_at > now()) THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  RETURN QUERY
  SELECT * FROM (
    SELECT
      awr.id, 'affiliate'::text, awr.affiliate_id,
      COALESCE(NULLIF(up.full_name, ''), split_part(COALESCE(up.email, u.email::text, ''), '@', 1))::text,
      COALESCE(up.email, u.email::text, '')::text,
      COALESCE(up.phone_number, '')::text,
      awr.amount::numeric,
      CASE WHEN awr.status = 'paid' THEN 'completed' ELSE awr.status END::text,
      COALESCE(awr.payment_method, 'bank_transfer')::text,
      COALESCE(NULLIF(awr.bank_name, ''), up.bank_name, '')::text,
      COALESCE(NULLIF(awr.bank_account_number, ''), up.bank_account_number, '')::text,
      COALESCE(NULLIF(awr.bank_account_name, ''), up.bank_account_name, '')::text,
      ''::text,
      awr.notes::text, awr.admin_notes::text, awr.created_at, awr.processed_at
    FROM affiliate_withdrawal_requests awr
    LEFT JOIN user_profiles up ON up.id = awr.affiliate_id
    LEFT JOIN auth.users u ON u.id = awr.affiliate_id

    UNION ALL

    SELECT
      cwr.id, 'contributor'::text, cwr.contributor_id,
      COALESCE(NULLIF(up.full_name, ''), split_part(COALESCE(up.email, ''), '@', 1))::text,
      COALESCE(up.email, '')::text,
      COALESCE(up.phone_number, '')::text,
      cwr.amount::numeric,
      CASE WHEN cwr.status = 'paid' THEN 'completed' ELSE cwr.status END::text,
      COALESCE(cwr.payment_method, 'bank_transfer')::text,
      COALESCE(up.bank_name, '')::text,
      COALESCE(up.bank_account_number, '')::text,
      COALESCE(up.bank_account_name, '')::text,
      COALESCE(cwr.account_details, '')::text,
      cwr.notes::text, cwr.admin_notes::text, cwr.created_at, cwr.processed_at
    FROM contributor_withdrawal_requests cwr
    LEFT JOIN user_profiles up ON up.id = cwr.contributor_id
  ) w
  ORDER BY w.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION admin_process_withdrawal(
  p_session_token text,
  p_kind text,
  p_request_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_user uuid;
  v_amount numeric;
  v_current text;
BEGIN
  SELECT admin_id INTO v_admin_id FROM admin_sessions WHERE token = p_session_token AND expires_at > now();
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Sesi admin tamat. Sila log masuk semula.');
  END IF;
  IF p_status NOT IN ('approved', 'rejected', 'completed') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Status tidak sah');
  END IF;

  IF p_kind = 'affiliate' THEN
    SELECT affiliate_id, amount, status INTO v_user, v_amount, v_current
    FROM affiliate_withdrawal_requests WHERE id = p_request_id FOR UPDATE;
  ELSIF p_kind = 'contributor' THEN
    SELECT contributor_id, amount, status INTO v_user, v_amount, v_current
    FROM contributor_withdrawal_requests WHERE id = p_request_id FOR UPDATE;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Jenis tidak sah');
  END IF;

  IF v_user IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permohonan tidak dijumpai');
  END IF;
  IF v_current NOT IN ('pending', 'approved') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permohonan ini sudah selesai diproses');
  END IF;
  IF v_current = 'approved' AND p_status = 'approved' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Permohonan sudah diluluskan');
  END IF;

  IF p_kind = 'affiliate' THEN
    UPDATE affiliate_withdrawal_requests
    SET status = p_status, admin_notes = COALESCE(p_admin_notes, admin_notes),
        processed_by = v_admin_id, processed_at = now()
    WHERE id = p_request_id;
    IF p_status = 'completed' THEN
      UPDATE affiliate_profiles
      SET pending_earnings = GREATEST(pending_earnings - v_amount, 0),
          paid_earnings = paid_earnings + v_amount, updated_at = now()
      WHERE user_id = v_user;
    END IF;
  ELSE
    UPDATE contributor_withdrawal_requests
    SET status = p_status, admin_notes = COALESCE(p_admin_notes, admin_notes),
        processed_by = v_admin_id, processed_at = now()
    WHERE id = p_request_id;
    IF p_status = 'completed' THEN
      UPDATE contributor_profiles
      SET pending_earnings = GREATEST(pending_earnings - v_amount, 0),
          paid_earnings = paid_earnings + v_amount
      WHERE user_id = v_user;
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION admin_get_withdrawals(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_process_withdrawal(text, text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_get_withdrawals(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_process_withdrawal(text, text, uuid, text, text) TO anon, authenticated;
