/*
  # Add Admin Visibility Management Function

  ## Overview
  Create a function to allow admins to change visibility settings
  of admin accounts (show/hide from public).

  ## Changes
  1. Create `update_admin_visibility` function
    - Allows changing is_public field
    - Only accessible by authenticated admin sessions
    - Logs changes to admin activity logs

  ## Security
  - SECURITY DEFINER to bypass RLS
  - Validates admin session before allowing changes
  - Logs all visibility changes for audit purposes
*/

-- Create function to update admin visibility
CREATE OR REPLACE FUNCTION update_admin_visibility(
  p_target_admin_id uuid,
  p_is_public boolean,
  p_admin_session_token text
)
RETURNS TABLE(success boolean, message text)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_performing_admin_id uuid;
  v_target_username text;
BEGIN
  -- Verify the admin session
  SELECT admin_id INTO v_performing_admin_id
  FROM admin_sessions
  WHERE token = p_admin_session_token
  AND expires_at > now();

  IF v_performing_admin_id IS NULL THEN
    RETURN QUERY SELECT false, 'Invalid or expired admin session'::text;
    RETURN;
  END IF;

  -- Check if target admin exists
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = p_target_admin_id) THEN
    RETURN QUERY SELECT false, 'Target admin not found'::text;
    RETURN;
  END IF;

  -- Get target admin username for logging
  SELECT username INTO v_target_username
  FROM admin_users
  WHERE id = p_target_admin_id;

  -- Update the visibility
  UPDATE admin_users
  SET is_public = p_is_public,
      updated_at = now()
  WHERE id = p_target_admin_id;

  -- Log the activity
  INSERT INTO admin_activity_logs (
    admin_id,
    action_type,
    action_description,
    affected_table,
    affected_id
  )
  VALUES (
    v_performing_admin_id,
    'visibility_change',
    format('Changed visibility of admin %s to %s', v_target_username, CASE WHEN p_is_public THEN 'public' ELSE 'hidden' END),
    'admin_users',
    p_target_admin_id
  );

  RETURN QUERY SELECT 
    true, 
    format('Admin visibility updated to %s', CASE WHEN p_is_public THEN 'public' ELSE 'hidden' END)::text;
END;
$$;

COMMENT ON FUNCTION update_admin_visibility IS 'Update admin account visibility (public/hidden). Requires valid admin session.';

-- Grant execute permission
GRANT EXECUTE ON FUNCTION update_admin_visibility(uuid, boolean, text) TO authenticated, anon;
