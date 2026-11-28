
-- Create learning categories table
CREATE TABLE IF NOT EXISTS learning_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE learning_categories ENABLE ROW LEVEL SECURITY;

-- Anyone can read active categories
CREATE POLICY "Anyone can read active learning categories"
  ON learning_categories FOR SELECT TO anon, authenticated
  USING (is_active = true);

-- Admin can read all (including inactive)
CREATE POLICY "Admin can read all learning categories"
  ON learning_categories FOR SELECT TO anon
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Insert default categories
INSERT INTO learning_categories (name, slug, display_order) VALUES
  ('Beginner', 'beginner', 1),
  ('Intermediate', 'intermediate', 2),
  ('Advanced', 'advanced', 3),
  ('Tips', 'tips', 4),
  ('Best Practices', 'best-practices', 5),
  ('General', 'general', 6)
ON CONFLICT (name) DO NOTHING;

-- Admin RPC: insert learning category
CREATE OR REPLACE FUNCTION admin_insert_learning_category(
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

  IF EXISTS (SELECT 1 FROM learning_categories WHERE name = p_name) THEN
    RETURN json_build_object('success', false, 'message', 'Kategori ini sudah wujud');
  END IF;

  INSERT INTO learning_categories (name, slug, display_order, is_active)
  VALUES (p_name, p_slug, p_display_order, true)
  RETURNING id INTO v_id;

  RETURN json_build_object('success', true, 'message', 'Kategori berjaya ditambah', 'id', v_id);
END;
$$;

-- Admin RPC: update learning category
CREATE OR REPLACE FUNCTION admin_update_learning_category(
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

  UPDATE learning_categories
  SET name = p_name, slug = p_slug, updated_at = now()
  WHERE id = p_category_id;

  RETURN json_build_object('success', true, 'message', 'Category updated');
END;
$$;

-- Admin RPC: delete learning category
CREATE OR REPLACE FUNCTION admin_delete_learning_category(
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

  SELECT name INTO v_name FROM learning_categories WHERE id = p_category_id;

  IF v_name IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Category not found');
  END IF;

  DELETE FROM learning_categories WHERE id = p_category_id;

  RETURN json_build_object('success', true, 'message', 'Category deleted');
END;
$$;

-- Admin RPC: toggle active
CREATE OR REPLACE FUNCTION admin_toggle_learning_category_active(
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

  UPDATE learning_categories
  SET is_active = p_is_active, updated_at = now()
  WHERE id = p_category_id;

  RETURN json_build_object('success', true, 'message', 'Category status updated');
END;
$$;

GRANT EXECUTE ON FUNCTION admin_insert_learning_category TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_update_learning_category TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_delete_learning_category TO anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_toggle_learning_category_active TO anon, authenticated;
