/*
# Enable secure admin prompt creation and CSV import

1. Purpose
- Add the missing server-side function used to create prompts from the admin panel and CSV imports.
- Ensure every imported or manually added prompt is written to the real `prompts` table only after validating the active admin session.

2. New function
- `admin_insert_prompt` accepts the prompt title, content, category, image details, creator, tags, storyboard, AI model, and subtitle.
- It rejects expired or invalid admin sessions and duplicate titles.
- It returns the created prompt id and success status.

3. Security
- The function runs as `SECURITY DEFINER` with a fixed search path.
- It validates `admin_sessions.session_token`, expiry, and active admin status before inserting.
- Execute access is limited to the browser roles needed by the admin panel; the function itself enforces the admin check.

4. Data integrity
- Existing prompt rows are not changed or removed.
- Duplicate titles are rejected case-insensitively.
*/

CREATE OR REPLACE FUNCTION public.admin_insert_prompt(
  p_session_token text,
  p_title text,
  p_content text,
  p_category text DEFAULT 'General',
  p_image_url text DEFAULT NULL,
  p_image_path text DEFAULT NULL,
  p_created_by text DEFAULT 'Admin',
  p_tags text[] DEFAULT '{}',
  p_storyboard text DEFAULT NULL,
  p_ai_model text DEFAULT NULL,
  p_subtitle text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_prompt_id uuid;
BEGIN
  SELECT s.admin_id INTO v_admin_id
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  IF nullif(trim(p_title), '') IS NULL OR nullif(trim(p_content), '') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Title and content are required');
  END IF;

  IF EXISTS (
    SELECT 1 FROM prompts WHERE lower(trim(title)) = lower(trim(p_title))
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'A prompt with this title already exists');
  END IF;

  INSERT INTO prompts (
    title, subtitle, content, storyboard, category, tags, created_by,
    image_url, image_path, ai_model
  ) VALUES (
    trim(p_title), nullif(trim(p_subtitle), ''), p_content, p_storyboard,
    coalesce(nullif(trim(p_category), ''), 'General'), coalesce(p_tags, '{}'),
    coalesce(nullif(trim(p_created_by), ''), 'Admin'), p_image_url, p_image_path, p_ai_model
  )
  RETURNING id INTO v_prompt_id;

  RETURN jsonb_build_object('success', true, 'id', v_prompt_id);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_insert_prompt(text, text, text, text, text, text, text, text[], text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_insert_prompt(text, text, text, text, text, text, text, text[], text, text, text) TO anon, authenticated;
