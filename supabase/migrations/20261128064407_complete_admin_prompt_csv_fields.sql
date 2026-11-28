/*
# Complete admin prompt CSV field updates

1. Purpose
- Make CSV imports and prompt editing persist all supported prompt fields, not only title and content.

2. Modified function
- `admin_update_prompt` now updates subtitle, tags, AI model, storyboard, image URL, and image path when those values are supplied.
- Existing lock fields and admin session validation remain unchanged.

3. Security
- Only an active admin session token can update a prompt.
- The function remains `SECURITY DEFINER` with a fixed search path.

4. Data integrity
- Fields omitted from an update keep their existing values.
- Existing prompt records are updated in place; no records are deleted or recreated.
*/

CREATE OR REPLACE FUNCTION public.admin_update_prompt(
  p_session_token text,
  p_prompt_id uuid,
  p_updates jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_updated_prompt jsonb;
BEGIN
  SELECT au.id INTO v_admin_id
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  UPDATE prompts SET
    title = COALESCE((p_updates->>'title')::text, title),
    subtitle = CASE WHEN p_updates ? 'subtitle' THEN (p_updates->>'subtitle')::text ELSE subtitle END,
    content = COALESCE((p_updates->>'content')::text, content),
    storyboard = CASE WHEN p_updates ? 'storyboard' THEN (p_updates->>'storyboard')::jsonb ELSE storyboard END,
    category = COALESCE((p_updates->>'category')::text, category),
    tags = CASE WHEN p_updates ? 'tags' THEN ARRAY(SELECT jsonb_array_elements_text(p_updates->'tags')) ELSE tags END,
    ai_model = CASE WHEN p_updates ? 'ai_model' THEN (p_updates->>'ai_model')::text ELSE ai_model END,
    image_url = CASE WHEN p_updates ? 'image_url' THEN (p_updates->>'image_url')::text ELSE image_url END,
    image_path = CASE WHEN p_updates ? 'image_path' THEN (p_updates->>'image_path')::text ELSE image_path END,
    is_locked = COALESCE((p_updates->>'is_locked')::boolean, is_locked),
    lock_reason = CASE WHEN p_updates ? 'lock_reason' THEN (p_updates->>'lock_reason')::text ELSE lock_reason END,
    locked_at = CASE WHEN (p_updates->>'is_locked')::boolean = true THEN now() WHEN (p_updates->>'is_locked')::boolean = false THEN NULL ELSE locked_at END,
    locked_by = CASE WHEN (p_updates->>'is_locked')::boolean = true THEN v_admin_id WHEN (p_updates->>'is_locked')::boolean = false THEN NULL ELSE locked_by END
  WHERE id = p_prompt_id
  RETURNING jsonb_build_object(
    'id', id, 'title', title, 'subtitle', subtitle, 'content', content,
    'category', category, 'tags', tags, 'ai_model', ai_model,
    'image_url', image_url, 'image_path', image_path, 'is_locked', is_locked,
    'lock_reason', lock_reason, 'locked_at', locked_at, 'locked_by', locked_by,
    'created_at', created_at::text, 'copy_count', copy_count
  ) INTO v_updated_prompt;

  IF v_updated_prompt IS NULL THEN
    RAISE EXCEPTION 'Prompt not found';
  END IF;

  RETURN v_updated_prompt;
END;
$$;
