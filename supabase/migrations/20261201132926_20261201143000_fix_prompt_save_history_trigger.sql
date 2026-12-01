/*
# Prevent user saves from entering admin edit history

1. Purpose
- Fixes prompt saves failing when the save-count trigger updates a prompt.
- Regular users saving or unsaving a prompt must not be recorded as admins in
  `content_edit_history`.

2. Modified Functions
- `log_content_changes()` now exits without writing history when the current
  authenticated identity is not present in `admin_users`.
- Admin prompt changes continue to be recorded in `content_edit_history`.

3. Security and Data Integrity
- The existing foreign-key relationship from `content_edit_history.admin_id`
  to `admin_users.id` is preserved.
- No tables, columns, saved prompts, or prompt records are deleted or changed.
- This prevents a normal user's `auth.uid()` from being inserted into the
  admin-only `admin_id` column.

4. Important Notes
- The fix applies to both prompt saves and unsaves because both update the
  prompt's save counter.
- The existing RLS rules and favorite access rules remain unchanged.
*/

CREATE OR REPLACE FUNCTION log_content_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_action text;
  v_changes jsonb;
  v_content_type text;
  v_admin_id uuid;
BEGIN
  v_admin_id := auth.uid();

  IF NOT EXISTS (
    SELECT 1
    FROM admin_users
    WHERE id = v_admin_id
  ) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_content_type := TG_TABLE_NAME;
  IF v_content_type = 'prompts' THEN
    v_content_type := 'prompt';
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_action := 'created';
    v_changes := to_jsonb(NEW);
  ELSIF TG_OP = 'UPDATE' THEN
    v_action := 'updated';
    v_changes := jsonb_build_object(
      'old', to_jsonb(OLD),
      'new', to_jsonb(NEW)
    );
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'deleted';
    v_changes := to_jsonb(OLD);
  END IF;

  INSERT INTO content_edit_history (content_type, content_id, admin_id, action, changes)
  VALUES (
    v_content_type,
    COALESCE(NEW.id, OLD.id),
    v_admin_id,
    v_action,
    v_changes
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;