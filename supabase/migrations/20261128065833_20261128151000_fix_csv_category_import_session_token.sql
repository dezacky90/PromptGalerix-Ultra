/*
# Fix CSV prompt import category session validation

1. Purpose
- Fixes CSV imports that include a new category.
- The category import function previously checked the removed `admin_sessions.session_token` column, causing category creation to fail before prompts could be saved.

2. Modified Database Objects
- `admin_insert_category(text, text, text, text)`.
- Changes the admin-session lookup to use the live `admin_sessions.token` column.
- Keeps category name, slug, icon, duplicate handling, and success response unchanged.

3. Data Safety
- No tables, columns, or existing category/prompt rows are removed or modified.
- Existing categories remain unchanged.
- Categories are still inserted only when the supplied slug does not already exist.

4. Security
- Preserves the existing `SECURITY DEFINER` function and `public` search path.
- Preserves active-admin and non-expired-session validation.
- Does not loosen table policies or grants.

5. Compatibility
- The existing frontend CSV import call and function signature remain unchanged.
- The migration is safe to re-run because it replaces the existing function only.
*/

CREATE OR REPLACE FUNCTION public.admin_insert_category(
  p_session_token text,
  p_name text,
  p_slug text,
  p_icon text DEFAULT 'folder'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_admin_id uuid;
  v_id uuid;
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

  INSERT INTO public.prompt_categories (name, slug, icon)
  VALUES (p_name, p_slug, p_icon)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$function$;
