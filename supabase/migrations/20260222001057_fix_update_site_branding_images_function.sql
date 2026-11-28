/*
  # Fix update_site_branding_images Function

  1. Changes
    - Replace COALESCE logic with explicit per-column updates
    - Handle empty string as NULL (for removing images)
    - Each image URL is updated independently based on whether the parameter is provided

  2. Important Notes
    - Pass empty string '' to clear/remove an image
    - Pass NULL to leave an image unchanged
    - The function uses SECURITY DEFINER to bypass RLS
*/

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
    login_image_url = CASE
      WHEN p_login_image_url IS NULL THEN login_image_url
      WHEN p_login_image_url = '' THEN NULL
      ELSE p_login_image_url
    END,
    register_image_url = CASE
      WHEN p_register_image_url IS NULL THEN register_image_url
      WHEN p_register_image_url = '' THEN NULL
      ELSE p_register_image_url
    END,
    admin_login_image_url = CASE
      WHEN p_admin_login_image_url IS NULL THEN admin_login_image_url
      WHEN p_admin_login_image_url = '' THEN NULL
      ELSE p_admin_login_image_url
    END,
    updated_at = NOW()
  WHERE true;

  RETURN json_build_object('success', true, 'message', 'Branding images updated successfully');
END;
$$;

GRANT EXECUTE ON FUNCTION update_site_branding_images TO authenticated, anon;
