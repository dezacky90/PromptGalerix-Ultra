/*
  # Fix admin_insert_prompt Function Column Names

  ## Changes
  - Fix session validation to use correct column name `token` (not `session_token`)
  - Remove reference to non-existent `is_active` column on admin_sessions
  - Join admin_users to check `is_active` there instead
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
  p_ai_model text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_prompt_id uuid;
  v_existing_id uuid;
BEGIN
  -- Validate admin session token using correct column names
  SELECT s.admin_id INTO v_admin_id
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object('error', 'Invalid or expired admin session');
  END IF;

  -- Check for duplicate title
  SELECT id INTO v_existing_id
  FROM prompts
  WHERE title = p_title
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN json_build_object('error', 'A prompt with this title already exists. Please use a different title.');
  END IF;

  -- Insert the prompt
  INSERT INTO prompts (
    title,
    content,
    storyboard,
    category,
    tags,
    created_by,
    image_url,
    image_path,
    ai_model
  ) VALUES (
    p_title,
    p_content,
    p_storyboard,
    p_category,
    COALESCE(p_tags, '{}'),
    COALESCE(p_created_by, 'Admin'),
    p_image_url,
    p_image_path,
    p_ai_model
  )
  RETURNING id INTO v_prompt_id;

  RETURN json_build_object('id', v_prompt_id, 'success', true);
END;
$$;
