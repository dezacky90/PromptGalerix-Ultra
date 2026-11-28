/*
  # Create Secure Function to Update Site Settings

  1. New Functions
    - `update_site_settings` - Securely update site settings with admin verification
      - Verifies admin session token before allowing updates
      - Uses SECURITY DEFINER to bypass RLS
      - Updates site_settings table with new lock states
      - Returns updated settings on success

  2. Security
    - Function runs with elevated privileges (SECURITY DEFINER)
    - Validates admin session before any updates
    - Only allows updates if session is valid and not expired
    - Prevents unauthorized updates through RLS bypass

  3. Usage
    - Frontend calls this function with session token and new settings
    - Function validates admin, then updates settings
    - Returns success with updated data or error
*/

-- Drop the restrictive RLS policy we just created (it won't work with frontend approach)
DROP POLICY IF EXISTS "Only admins can update site settings" ON site_settings;

-- Create a simpler policy that denies direct updates
CREATE POLICY "No direct updates to site settings"
  ON site_settings
  FOR UPDATE
  TO authenticated, anon
  USING (false)
  WITH CHECK (false);

-- Create secure function to update site settings with admin verification
CREATE OR REPLACE FUNCTION update_site_settings(
  p_session_token text,
  p_upload_button_locked boolean,
  p_elearning_button_locked boolean,
  p_updated_by text
)
RETURNS TABLE(
  id uuid,
  upload_button_locked boolean,
  elearning_button_locked boolean,
  updated_at timestamptz,
  updated_by text,
  created_at timestamptz
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_admin_id uuid;
  v_is_valid boolean;
BEGIN
  -- Verify admin session
  SELECT admin_sessions.admin_id, (admin_sessions.expires_at > now()) INTO v_admin_id, v_is_valid
  FROM admin_sessions
  WHERE admin_sessions.token = p_session_token
  LIMIT 1;

  -- If session not found or expired, raise error
  IF v_admin_id IS NULL OR NOT v_is_valid THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  -- Update site settings (bypasses RLS due to SECURITY DEFINER)
  RETURN QUERY
  UPDATE site_settings
  SET 
    upload_button_locked = p_upload_button_locked,
    elearning_button_locked = p_elearning_button_locked,
    updated_at = now(),
    updated_by = p_updated_by
  RETURNING 
    site_settings.id,
    site_settings.upload_button_locked,
    site_settings.elearning_button_locked,
    site_settings.updated_at,
    site_settings.updated_by,
    site_settings.created_at;
END;
$$;

-- Grant execute permission to authenticated and anon users
GRANT EXECUTE ON FUNCTION update_site_settings TO authenticated, anon;
