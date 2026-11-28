
CREATE OR REPLACE FUNCTION admin_insert_category(
  p_session_token text,
  p_name text,
  p_slug text,
  p_display_order integer DEFAULT 0
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_valid boolean;
  v_id uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE token = p_session_token
    AND expires_at > now()
  ) INTO v_valid;

  IF NOT v_valid THEN
    RETURN json_build_object('success', false, 'message', 'Invalid or expired session');
  END IF;

  -- Check for duplicate name
  IF EXISTS (SELECT 1 FROM prompt_categories WHERE name = p_name) THEN
    RETURN json_build_object('success', false, 'message', 'Kategori ini sudah wujud');
  END IF;

  -- Check for duplicate slug
  IF EXISTS (SELECT 1 FROM prompt_categories WHERE slug = p_slug) THEN
    RETURN json_build_object('success', false, 'message', 'Slug kategori sudah wujud');
  END IF;

  INSERT INTO prompt_categories (name, slug, display_order, is_active)
  VALUES (p_name, p_slug, p_display_order, true)
  RETURNING id INTO v_id;

  RETURN json_build_object('success', true, 'message', 'Kategori berjaya ditambah', 'id', v_id);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_insert_category TO anon, authenticated;
