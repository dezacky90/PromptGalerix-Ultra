/*
  # Fix update_site_settings Function - Add WHERE Clause

  1. Changes
    - Recreate the `update_site_settings` function with proper WHERE clause
    - The UPDATE statement now includes `WHERE true` to update the single settings row
    - This resolves the "UPDATE requires a WHERE clause" error

  2. Security
    - Maintains SECURITY DEFINER to bypass RLS
    - Keeps admin session verification before updates
    - No changes to security model

  3. Important Notes
    - PostgreSQL requires WHERE clause on UPDATE statements for safety
    - Since site_settings table has only one row, `WHERE true` is appropriate
    - The function validates admin session before allowing any updates
*/

-- Drop and recreate the function with proper WHERE clause
DROP FUNCTION IF EXISTS update_site_settings(text, boolean, boolean, text);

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

  -- Update site settings with WHERE clause (bypasses RLS due to SECURITY DEFINER)
  RETURN QUERY
  UPDATE site_settings
  SET 
    upload_button_locked = p_upload_button_locked,
    elearning_button_locked = p_elearning_button_locked,
    updated_at = now(),
    updated_by = p_updated_by
  WHERE true  -- Updates the single settings row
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
