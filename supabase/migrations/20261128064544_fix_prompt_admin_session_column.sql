/*
# Fix prompt admin session validation

1. Purpose
- Align prompt management RPC functions with the live `admin_sessions.token` column.
- Restore reliable prompt creation, import, update, and deletion for active admins.

2. Modified functions
- `admin_insert_prompt`
- `admin_update_prompt`
- `admin_delete_prompt`
- `admin_delete_prompts`

3. Security
- Every function validates the supplied admin token, expiry, and active admin account before changing data.
- Functions remain `SECURITY DEFINER` with a fixed search path.

4. Data integrity
- No prompt records are removed by this migration.
- Existing prompt fields and CSV behavior are preserved.
*/

CREATE OR REPLACE FUNCTION public.admin_insert_prompt(
  p_session_token text, p_title text, p_content text,
  p_category text DEFAULT 'General', p_image_url text DEFAULT NULL,
  p_image_path text DEFAULT NULL, p_created_by text DEFAULT 'Admin',
  p_tags text[] DEFAULT '{}', p_storyboard text DEFAULT NULL,
  p_ai_model text DEFAULT NULL, p_subtitle text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_admin_id uuid; v_prompt_id uuid;
BEGIN
  SELECT s.admin_id INTO v_admin_id
  FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token AND s.expires_at > now() AND au.is_active = true LIMIT 1;
  IF v_admin_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session'); END IF;
  IF nullif(trim(p_title), '') IS NULL OR nullif(trim(p_content), '') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Title and content are required');
  END IF;
  IF EXISTS (SELECT 1 FROM prompts WHERE lower(trim(title)) = lower(trim(p_title))) THEN
    RETURN jsonb_build_object('success', false, 'error', 'A prompt with this title already exists');
  END IF;
  INSERT INTO prompts (title, subtitle, content, storyboard, category, tags, created_by, image_url, image_path, ai_model)
  VALUES (trim(p_title), nullif(trim(p_subtitle), ''), p_content,
    CASE WHEN nullif(trim(p_storyboard), '') IS NULL THEN NULL ELSE to_jsonb(p_storyboard) END,
    coalesce(nullif(trim(p_category), ''), 'General'), coalesce(p_tags, '{}'),
    coalesce(nullif(trim(p_created_by), ''), 'Admin'), p_image_url, p_image_path, p_ai_model)
  RETURNING id INTO v_prompt_id;
  RETURN jsonb_build_object('success', true, 'id', v_prompt_id);
END; $$;

CREATE OR REPLACE FUNCTION public.admin_update_prompt(
  p_session_token text, p_prompt_id uuid, p_updates jsonb
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_admin_id uuid; v_updated_prompt jsonb;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid or expired admin session'; END IF;
  UPDATE prompts SET
    title = COALESCE((p_updates->>'title')::text, title),
    subtitle = CASE WHEN p_updates ? 'subtitle' THEN (p_updates->>'subtitle')::text ELSE subtitle END,
    content = COALESCE((p_updates->>'content')::text, content),
    storyboard = CASE WHEN p_updates ? 'storyboard' THEN to_jsonb(p_updates->>'storyboard') ELSE storyboard END,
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
  RETURNING jsonb_build_object('id', id, 'title', title, 'subtitle', subtitle, 'content', content, 'category', category, 'tags', tags, 'ai_model', ai_model, 'image_url', image_url, 'image_path', image_path, 'is_locked', is_locked, 'lock_reason', lock_reason, 'locked_at', locked_at, 'locked_by', locked_by, 'created_at', created_at::text, 'copy_count', copy_count) INTO v_updated_prompt;
  IF v_updated_prompt IS NULL THEN RAISE EXCEPTION 'Prompt not found'; END IF;
  RETURN v_updated_prompt;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_delete_prompt(p_session_token text, p_prompt_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid or expired admin session'; END IF;
  DELETE FROM prompts WHERE id = p_prompt_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Prompt not found'; END IF;
  RETURN jsonb_build_object('success', true, 'message', 'Prompt deleted successfully');
END; $$;

CREATE OR REPLACE FUNCTION public.admin_delete_prompts(p_session_token text, p_prompt_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_admin_id uuid; v_count integer;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  DELETE FROM prompts WHERE id = ANY(p_prompt_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'deleted_count', v_count);
END; $$;
