/*
  # Create Admin Update Pro Tool Function

  1. New Functions
    - `admin_update_pro_tool` - Allows admin to update pro tool data including image URL
      - Validates admin session token
      - Updates tool fields: name, description, icon_name, color_from, color_to, image_url, size, display_order, is_active, is_coming_soon, external_url
      - Returns success/failure status

  2. Security
    - Function uses SECURITY DEFINER to bypass RLS
    - Validates admin session token before making changes
    - Consistent with other admin RPC functions in the codebase
*/

CREATE OR REPLACE FUNCTION public.admin_update_pro_tool(
  p_session_token text,
  p_tool_id uuid,
  p_name text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_icon_name text DEFAULT NULL,
  p_color_from text DEFAULT NULL,
  p_color_to text DEFAULT NULL,
  p_image_url text DEFAULT NULL,
  p_size text DEFAULT NULL,
  p_display_order integer DEFAULT NULL,
  p_is_active boolean DEFAULT NULL,
  p_is_coming_soon boolean DEFAULT NULL,
  p_external_url text DEFAULT NULL
)
RETURNS TABLE(success boolean, message text)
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
    AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RETURN QUERY SELECT false, 'Invalid or expired admin session'::text;
    RETURN;
  END IF;

  UPDATE pro_tools SET
    name = COALESCE(p_name, name),
    description = COALESCE(p_description, description),
    icon_name = COALESCE(p_icon_name, icon_name),
    color_from = COALESCE(p_color_from, color_from),
    color_to = COALESCE(p_color_to, color_to),
    image_url = p_image_url,
    size = COALESCE(p_size, size),
    display_order = COALESCE(p_display_order, display_order),
    is_active = COALESCE(p_is_active, is_active),
    is_coming_soon = COALESCE(p_is_coming_soon, is_coming_soon),
    external_url = p_external_url,
    updated_at = now()
  WHERE id = p_tool_id;

  RETURN QUERY SELECT true, 'Tool updated successfully'::text;
END;
$$;
