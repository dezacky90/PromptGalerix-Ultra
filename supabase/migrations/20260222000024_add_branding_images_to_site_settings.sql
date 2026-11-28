/*
  # Add Branding Images to Site Settings

  1. Modified Tables
    - `site_settings`
      - `login_image_url` (text) - Image shown on user login page
      - `register_image_url` (text) - Image shown on user registration page
      - `admin_login_image_url` (text) - Image shown on admin login page

  2. Security
    - Uses existing RLS policies on site_settings
    - Updates go through admin-verified functions

  3. Important Notes
    - These URLs are loaded by the Login, Register, and AdminLogin pages
    - Admin can upload images via AdminSettings and the URLs are stored here
    - Falls back to default images if no URL is set
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'site_settings' AND column_name = 'login_image_url'
  ) THEN
    ALTER TABLE site_settings ADD COLUMN login_image_url text DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'site_settings' AND column_name = 'register_image_url'
  ) THEN
    ALTER TABLE site_settings ADD COLUMN register_image_url text DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'site_settings' AND column_name = 'admin_login_image_url'
  ) THEN
    ALTER TABLE site_settings ADD COLUMN admin_login_image_url text DEFAULT NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION update_site_branding_images(
  p_session_token text,
  p_login_image_url text DEFAULT NULL,
  p_register_image_url text DEFAULT NULL,
  p_admin_login_image_url text DEFAULT NULL
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  UPDATE site_settings
  SET
    login_image_url = COALESCE(p_login_image_url, login_image_url),
    register_image_url = COALESCE(p_register_image_url, register_image_url),
    admin_login_image_url = COALESCE(p_admin_login_image_url, admin_login_image_url),
    updated_at = NOW()
  WHERE true;

  RETURN json_build_object('success', true, 'message', 'Branding images updated successfully');
END;
$$;

GRANT EXECUTE ON FUNCTION update_site_branding_images TO authenticated, anon;
