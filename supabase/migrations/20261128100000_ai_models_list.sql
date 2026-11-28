/*
  # AI model list (editable by admin)

  The "Model AI" choices in the prompt editor used to be fixed in code. They now
  live in `ai_models`, so an admin can add a new model straight from the editor.

  - Anyone can read the list (it is only names).
  - admin_add_ai_model(token, name) adds one (case-insensitive unique).
*/
CREATE TABLE IF NOT EXISTS ai_models (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  display_order integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_models_name_lower_idx ON ai_models (lower(name));

ALTER TABLE ai_models ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "AI models are readable by everyone" ON ai_models;
CREATE POLICY "AI models are readable by everyone" ON ai_models FOR SELECT TO public USING (true);

-- Seed: the built-in list plus any model already used on a prompt
INSERT INTO ai_models (name, display_order)
VALUES ('nano banana pro', 1), ('nano banana fast', 2), ('ChatGPT', 3), ('Grok', 4), ('VEO', 5), ('Seedance 2.0', 6)
ON CONFLICT DO NOTHING;
INSERT INTO ai_models (name, display_order)
SELECT DISTINCT ON (lower(trim(ai_model))) trim(ai_model), 50
FROM prompts
WHERE ai_model IS NOT NULL AND trim(ai_model) <> ''
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION admin_add_ai_model(p_session_token text, p_name text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_name text := regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_existing text;
BEGIN
  SELECT admin_id INTO v_admin_id FROM admin_sessions WHERE token = p_session_token AND expires_at > now();
  IF v_admin_id IS NULL THEN
    RETURN json_build_object('success', false, 'message', 'Sesi admin tamat');
  END IF;
  IF v_name = '' OR length(v_name) > 40 THEN
    RETURN json_build_object('success', false, 'message', 'Nama model 1 hingga 40 aksara');
  END IF;

  SELECT name INTO v_existing FROM ai_models WHERE lower(name) = lower(v_name);
  IF v_existing IS NOT NULL THEN
    RETURN json_build_object('success', true, 'name', v_existing, 'existing', true);
  END IF;

  INSERT INTO ai_models (name, display_order)
  VALUES (v_name, (SELECT coalesce(max(display_order), 0) + 1 FROM ai_models));
  RETURN json_build_object('success', true, 'name', v_name);
END;
$$;

REVOKE ALL ON FUNCTION admin_add_ai_model(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_add_ai_model(text, text) TO anon, authenticated;
