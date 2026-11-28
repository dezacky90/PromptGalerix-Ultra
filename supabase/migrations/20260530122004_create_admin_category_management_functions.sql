/*
  # Create admin category management functions

  1. New Functions
    - `admin_update_category` - Updates category name/slug with session token validation
    - `admin_delete_category` - Deletes a category with session token validation
    - `admin_toggle_category_active` - Toggles is_active with session token validation
    - `admin_reorder_categories` - Swaps display_order between two categories

  2. Security
    - All functions validate admin session token before executing
    - Functions use SECURITY DEFINER to bypass RLS
    - search_path set to public for safety
*/

-- Function to update a category name
CREATE OR REPLACE FUNCTION admin_update_category(
  p_session_token text,
  p_category_id uuid,
  p_name text,
  p_slug text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE token = p_session_token
    AND expires_at > now()
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid or expired session');
  END IF;

  UPDATE prompt_categories
  SET name = p_name, slug = p_slug, updated_at = now()
  WHERE id = p_category_id;

  RETURN json_build_object('success', true, 'message', 'Category updated');
END;
$$;

-- Function to delete a category
CREATE OR REPLACE FUNCTION admin_delete_category(
  p_session_token text,
  p_category_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid boolean;
  v_name text;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE token = p_session_token
    AND expires_at > now()
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid or expired session');
  END IF;

  SELECT name INTO v_name FROM prompt_categories WHERE id = p_category_id;

  IF v_name IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Category not found');
  END IF;

  DELETE FROM prompt_categories WHERE id = p_category_id;

  RETURN json_build_object('success', true, 'message', 'Category deleted', 'name', v_name);
END;
$$;

-- Function to toggle category active status
CREATE OR REPLACE FUNCTION admin_toggle_category_active(
  p_session_token text,
  p_category_id uuid,
  p_is_active boolean
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE token = p_session_token
    AND expires_at > now()
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid or expired session');
  END IF;

  UPDATE prompt_categories
  SET is_active = p_is_active, updated_at = now()
  WHERE id = p_category_id;

  RETURN json_build_object('success', true, 'message', 'Category status updated');
END;
$$;

-- Function to swap display order between two categories
CREATE OR REPLACE FUNCTION admin_reorder_categories(
  p_session_token text,
  p_category_id_1 uuid,
  p_order_1 integer,
  p_category_id_2 uuid,
  p_order_2 integer
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE token = p_session_token
    AND expires_at > now()
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid or expired session');
  END IF;

  UPDATE prompt_categories SET display_order = p_order_1 WHERE id = p_category_id_1;
  UPDATE prompt_categories SET display_order = p_order_2 WHERE id = p_category_id_2;

  RETURN json_build_object('success', true, 'message', 'Order updated');
END;
$$;

-- Grant execute to anon and authenticated
GRANT EXECUTE ON FUNCTION admin_update_category TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_category TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_toggle_category_active TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_reorder_categories TO anon, authenticated;
