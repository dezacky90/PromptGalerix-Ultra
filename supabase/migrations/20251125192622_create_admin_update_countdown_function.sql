/*
  # Create Admin Update Countdown Function

  1. New Function
    - admin_update_countdown_settings - Allows authenticated admin to update countdown settings
    - Verifies admin session token from admin_sessions table
    - Bypasses RLS using SECURITY DEFINER
    
  2. Security
    - Validates admin session token exists and is not expired
    - Only admins with valid sessions can update countdown settings
    - Function runs with elevated privileges but checks are strict
*/

CREATE OR REPLACE FUNCTION public.admin_update_countdown_settings(
  p_admin_token text,
  p_countdown_id uuid,
  p_target_date timestamptz,
  p_is_active boolean,
  p_title text,
  p_description text,
  p_button_text text,
  p_button_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_result jsonb;
BEGIN
  -- Verify admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_admin_token
    AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Invalid or expired admin session'
    );
  END IF;

  -- Check if admin is active
  IF NOT EXISTS (
    SELECT 1 FROM admin_users
    WHERE id = v_admin_id AND is_active = true
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Admin account is not active'
    );
  END IF;

  -- Update countdown settings
  UPDATE countdown_settings
  SET 
    target_date = p_target_date,
    is_active = p_is_active,
    title = p_title,
    description = p_description,
    button_text = p_button_text,
    button_url = p_button_url,
    updated_at = now()
  WHERE id = p_countdown_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Countdown settings not found'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Countdown settings updated successfully'
  );
END;
$$;
