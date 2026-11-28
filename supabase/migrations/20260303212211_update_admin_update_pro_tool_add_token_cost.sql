/*
  # Update admin_update_pro_tool to support token_cost

  1. Changes
    - Adds `p_token_cost` parameter to the `admin_update_pro_tool` function
    - Updates the UPDATE statement to include token_cost column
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
  p_external_url text DEFAULT NULL,
  p_token_cost integer DEFAULT NULL
)
RETURNS TABLE(success boolean, message text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
    token_cost = COALESCE(p_token_cost, token_cost),
    updated_at = now()
  WHERE id = p_tool_id;

  RETURN QUERY SELECT true, 'Tool updated successfully'::text;
END;
$$;
