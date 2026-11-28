/*
  # Create Admin Update Prompt Function

  1. New Function
    - `admin_update_prompt()` - SECURITY DEFINER function to update prompts
    - Validates admin session token
    - Bypasses RLS to allow admin updates to locked content
    - Logs admin activity
  
  2. Security
    - Requires valid admin session token
    - Session must not be expired
    - Admin must be active
    - All updates are logged
*/

-- Create function to update prompts as admin
CREATE OR REPLACE FUNCTION admin_update_prompt(
  p_session_token text,
  p_prompt_id uuid,
  p_updates jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_admin_username text;
  v_updated_prompt jsonb;
BEGIN
  -- Verify admin session
  SELECT au.id, au.username
  INTO v_admin_id, v_admin_username
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token
    AND s.expires_at > now()
    AND s.is_active = true
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  -- Perform the update with all provided fields
  UPDATE prompts
  SET
    title = COALESCE((p_updates->>'title')::text, title),
    prompt_text = COALESCE((p_updates->>'prompt_text')::text, prompt_text),
    category = COALESCE((p_updates->>'category')::text, category),
    image_url = COALESCE((p_updates->>'image_url')::text, image_url),
    is_locked = COALESCE((p_updates->>'is_locked')::boolean, is_locked),
    lock_reason = CASE
      WHEN p_updates ? 'lock_reason' THEN (p_updates->>'lock_reason')::text
      ELSE lock_reason
    END,
    locked_at = CASE
      WHEN (p_updates->>'is_locked')::boolean = true THEN now()
      WHEN (p_updates->>'is_locked')::boolean = false THEN NULL
      ELSE locked_at
    END,
    locked_by = CASE
      WHEN (p_updates->>'is_locked')::boolean = true THEN v_admin_id
      WHEN (p_updates->>'is_locked')::boolean = false THEN NULL
      ELSE locked_by
    END
  WHERE id = p_prompt_id
  RETURNING jsonb_build_object(
    'id', id,
    'title', title,
    'prompt_text', prompt_text,
    'category', category,
    'image_url', image_url,
    'is_locked', is_locked,
    'lock_reason', lock_reason,
    'locked_at', locked_at,
    'locked_by', locked_by,
    'created_at', created_at,
    'copy_count', copy_count
  ) INTO v_updated_prompt;

  IF v_updated_prompt IS NULL THEN
    RAISE EXCEPTION 'Prompt not found';
  END IF;

  -- Log the activity
  PERFORM log_admin_activity(
    v_admin_id,
    'content_update',
    'Updated prompt: ' || (v_updated_prompt->>'title'),
    'prompts',
    p_prompt_id,
    NULL,
    NULL
  );

  RETURN v_updated_prompt;
END;
$$;
