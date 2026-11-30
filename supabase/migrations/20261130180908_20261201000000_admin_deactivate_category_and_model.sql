/*
# Admin soft-deactivate for prompt categories and AI models

## Purpose
Admins need to remove unwanted prompt categories and AI models from the
create/edit prompt form. Because existing prompts may reference those
category/model names, we soft-deactivate (set `is_active = false`) instead of
physically deleting rows. Deactivated entries stop appearing for new prompts,
but prompts that already use them keep their values and remain fully visible.

## Changes

### 1. Fix `admin_add_ai_model` session lookup
The existing function referenced `admin_sessions.session_token`, but the
`admin_sessions` table uses the column `token`. This made the function raise
a "column does not exist" error on every call. The frontend tolerated the
error and used the model name locally, but no row was ever inserted into
`ai_models`. This update corrects the lookup to `s.token` so models are
actually persisted.

### 2. New function: `admin_deactivate_category(p_session_token text, p_category_id uuid)`
- Verifies the admin session via `admin_sessions.token`.
- Sets `prompt_categories.is_active = false` for the matching id.
- Returns `jsonb_build_object('success', true)` on success.
- Raises `Invalid admin session` when the token is missing/expired.
- Raises `Kategori tidak dijumpai` when the id does not exist.
- This is a soft deactivation only; no rows are deleted, so prompts that
  reference the category name continue to display normally.

### 3. New function: `admin_deactivate_ai_model(p_session_token text, p_model_id uuid)`
- Verifies the admin session via `admin_sessions.token`.
- Sets `ai_models.is_active = false` for the matching id.
- Returns `jsonb_build_object('success', true)` on success.
- Raises `Invalid admin session` when the token is missing/expired.
- Raises `Model AI tidak dijumpai` when the id does not exist.
- Soft deactivation only; prompts that reference the model name keep it.

## Security
- Both new functions are `SECURITY DEFINER` with `SET search_path = public`.
- The caller is authorized from the `admin_sessions` join, never from a
  caller-supplied parameter.
- `EXECUTE` is revoked from `PUBLIC` and `anon` and granted to `authenticated`
  so only signed-in users with an admin session can call them.
- `admin_add_ai_model` is also corrected in place (same security shape).

## Notes
1. No tables or columns are dropped, renamed, or retyped.
2. Existing prompt rows are untouched; only the lookup tables' `is_active`
   flag changes.
3. The frontend create/edit form already filters `prompt_categories` by
   `is_active = true`; the editor will additionally filter `ai_models` by
   `is_active = true` while still showing models already used on prompts.
*/

-- 1. Fix admin_add_ai_model session lookup (column is `token`, not `session_token`)
CREATE OR REPLACE FUNCTION public.admin_add_ai_model(
  p_session_token text,
  p_name text,
  p_display_name text DEFAULT NULL,
  p_icon text DEFAULT 'sparkles'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_id uuid;
  v_display_name text;
BEGIN
  SELECT au.id INTO v_admin_id
  FROM public.admin_sessions s
  JOIN public.admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  v_display_name := COALESCE(p_display_name, p_name);

  INSERT INTO public.ai_models (name, display_name, icon)
  VALUES (p_name, v_display_name, p_icon)
  ON CONFLICT (name) DO UPDATE
    SET display_name = EXCLUDED.display_name, icon = EXCLUDED.icon, is_active = true
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success', true, 'id', v_id, 'name', p_name);
END;
$$;

-- 2. New: soft-deactivate a prompt category
CREATE OR REPLACE FUNCTION public.admin_deactivate_category(
  p_session_token text,
  p_category_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id
  FROM public.admin_sessions s
  JOIN public.admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  UPDATE public.prompt_categories
  SET is_active = false
  WHERE id = p_category_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kategori tidak dijumpai';
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 3. New: soft-deactivate an AI model
CREATE OR REPLACE FUNCTION public.admin_deactivate_ai_model(
  p_session_token text,
  p_model_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id
  FROM public.admin_sessions s
  JOIN public.admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token
    AND s.expires_at > now()
    AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid admin session';
  END IF;

  UPDATE public.ai_models
  SET is_active = false
  WHERE id = p_model_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Model AI tidak dijumpai';
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Lock down EXECUTE on the new + corrected admin functions
REVOKE EXECUTE ON FUNCTION public.admin_deactivate_category(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_deactivate_category(text, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_deactivate_ai_model(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_deactivate_ai_model(text, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_add_ai_model(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_ai_model(text, text, text, text) TO authenticated;
