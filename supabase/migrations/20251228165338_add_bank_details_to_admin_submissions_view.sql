/*
  # Add Bank Details to Admin Submissions View

  1. Changes
    - Update admin_get_submissions function to include bank details
    - Include bank_name, bank_account_number, bank_account_name from user_profiles
    - Makes it easier for admin to process payments

  2. Security
    - Only accessible by admins with valid session token
*/

-- Update admin_get_submissions to include bank details
CREATE OR REPLACE FUNCTION admin_get_submissions(
  p_session_token text,
  p_status_filter text DEFAULT 'all'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_submissions jsonb;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
  AND expires_at > now();
  
  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Invalid or expired admin session'
    );
  END IF;

  -- Get submissions with contributor info and bank details
  SELECT jsonb_agg(
    jsonb_build_object(
      'id', cs.id,
      'contributor_id', cs.contributor_id,
      'title', cs.title,
      'description', cs.description,
      'prompt_text', cs.prompt_text,
      'category', cs.category,
      'image_url', cs.image_url,
      'tags', cs.tags,
      'status', cs.status,
      'earning_amount', cs.earning_amount,
      'payment_status', cs.payment_status,
      'paid_at', cs.paid_at,
      'admin_notes', cs.admin_notes,
      'created_at', cs.created_at,
      'contributor_email', up.email,
      'contributor_name', up.full_name,
      'bank_name', up.bank_name,
      'bank_account_number', up.bank_account_number,
      'bank_account_name', up.bank_account_name
    )
    ORDER BY cs.created_at DESC
  ) INTO v_submissions
  FROM contributor_submissions cs
  LEFT JOIN user_profiles up ON up.id = cs.contributor_id
  WHERE 
    CASE 
      WHEN p_status_filter = 'all' THEN true
      ELSE cs.status = p_status_filter
    END;

  RETURN jsonb_build_object(
    'success', true,
    'data', COALESCE(v_submissions, '[]'::jsonb)
  );
END;
$$;