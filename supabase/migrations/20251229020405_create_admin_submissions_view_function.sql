/*
  # Create Admin Submissions View Function

  1. New Functions
    - `admin_get_contributor_submissions` - Fetch all submissions with user details and earnings

  2. Security
    - Verify admin session token before returning data
    - SECURITY DEFINER to bypass RLS

  3. Important Notes
    - This function allows admins to view all submission details
    - Include user profile and bank details for payment processing
*/

-- Function to get all contributor submissions for admin
CREATE OR REPLACE FUNCTION admin_get_contributor_submissions(
  p_session_token TEXT,
  p_status_filter TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  contributor_id UUID,
  title TEXT,
  description TEXT,
  category TEXT,
  prompt_text TEXT,
  image_url TEXT,
  tags TEXT[],
  status TEXT,
  admin_notes TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  earning_amount DECIMAL,
  payment_status TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  contributor_email TEXT,
  contributor_name TEXT,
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

  -- Return submissions with user details
  RETURN QUERY
  SELECT
    cs.id,
    cs.contributor_id,
    cs.title,
    cs.description,
    cs.category,
    cs.prompt_text,
    cs.image_url,
    cs.tags,
    cs.status,
    cs.admin_notes,
    cs.reviewed_by,
    cs.reviewed_at,
    cs.earning_amount,
    COALESCE(cs.payment_status, 'pending') as payment_status,
    cs.paid_at,
    cs.created_at,
    COALESCE(up.email, 'Unknown') as contributor_email,
    COALESCE(up.full_name, 'Unknown User') as contributor_name,
    COALESCE(up.bank_name, '') as bank_name,
    COALESCE(up.bank_account_number, '') as bank_account_number,
    COALESCE(up.bank_account_name, '') as bank_account_name
  FROM contributor_submissions cs
  LEFT JOIN user_profiles up ON up.id = cs.contributor_id
  WHERE (p_status_filter IS NULL OR cs.status = p_status_filter)
  ORDER BY cs.created_at DESC;
END;
$$;