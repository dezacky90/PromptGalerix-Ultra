/*
# Fix admin_insert_prompt session token column reference

1. Problem
- The latest version of admin_insert_prompt references s.session_token, but the
  admin_sessions table stores the token in a column named `token`.
- This causes every CSV import to fail with "Invalid or expired admin session"
  even when the admin is logged in.

2. Fix
- Replace s.session_token with s.token in the WHERE clause.
- Keep all other logic (subtitle, storyboard, ai_model, duplicate check) intact.
*/

CREATE OR REPLACE FUNCTION public.admin_insert_prompt(
  p_session_token text,
  p_title        text,
  p_content      text,
  p_category     text    DEFAULT 'General',
  p_image_url    text    DEFAULT NULL,
  p_image_path   text    DEFAULT NULL,
  p_created_by   text    DEFAULT 'Admin',
  p_tags         text[]  DEFAULT '{}',
  p_storyboard   text    DEFAULT NULL,
  p_ai_model     text    DEFAULT NULL,
  p_subtitle     text    DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id  uuid;
  v_prompt_id uuid;
BEGIN
  SELECT s.admin_id INTO v_admin_id
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token          -- correct column name
    AND s.expires_at > now()
    AND au.is_active = true
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  IF nullif(trim(p_title), '') IS NULL OR nullif(trim(p_content), '') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Title and content are required');
  END IF;

  IF EXISTS (SELECT 1 FROM prompts WHERE lower(trim(title)) = lower(trim(p_title))) THEN
    RETURN jsonb_build_object('success', false, 'error', 'A prompt with this title already exists');
  END IF;

  INSERT INTO prompts (
    title, subtitle, content, storyboard, category, tags,
    created_by, image_url, image_path, ai_model
  ) VALUES (
    trim(p_title),
    nullif(trim(p_subtitle), ''),
    p_content,
    CASE WHEN nullif(trim(p_storyboard), '') IS NULL THEN NULL ELSE to_jsonb(p_storyboard) END,
    coalesce(nullif(trim(p_category), ''), 'General'),
    coalesce(p_tags, '{}'),
    coalesce(nullif(trim(p_created_by), ''), 'Admin'),
    p_image_url,
    p_image_path,
    p_ai_model
  )
  RETURNING id INTO v_prompt_id;

  RETURN jsonb_build_object('success', true, 'id', v_prompt_id);
END;
$$;
