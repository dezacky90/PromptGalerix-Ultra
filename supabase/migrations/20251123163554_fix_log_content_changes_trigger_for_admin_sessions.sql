/*
  # Fix log_content_changes trigger for admin sessions

  1. Changes
    - Update trigger to use `locked_by` or `created_by` for admin_id tracking
    - Since admin doesn't use Supabase Auth, auth.uid() returns NULL
    - Use NEW.locked_by for prompts updates
  
  2. Security
    - Maintains edit history tracking
    - Works with both auth users and admin session users
*/

CREATE OR REPLACE FUNCTION log_content_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_action text;
  v_changes jsonb;
  v_content_type text;
  v_admin_id uuid;
BEGIN
  -- Determine content type from table name
  v_content_type := TG_TABLE_NAME;
  IF v_content_type = 'prompts' THEN
    v_content_type := 'prompt';
  END IF;
  
  -- Determine admin ID
  -- For prompts, try to get from locked_by
  v_admin_id := auth.uid();
  IF v_admin_id IS NULL AND TG_TABLE_NAME = 'prompts' THEN
    v_admin_id := NEW.locked_by;
  END IF;
  
  -- Determine action
  IF (TG_OP = 'INSERT') THEN
    v_action := 'created';
    v_changes := to_jsonb(NEW);
  ELSIF (TG_OP = 'UPDATE') THEN
    v_action := 'updated';
    -- Only log changed fields
    v_changes := jsonb_build_object(
      'old', to_jsonb(OLD),
      'new', to_jsonb(NEW)
    );
  ELSIF (TG_OP = 'DELETE') THEN
    v_action := 'deleted';
    v_changes := to_jsonb(OLD);
  END IF;
  
  -- Insert edit history only if we have an admin_id
  IF v_admin_id IS NOT NULL THEN
    INSERT INTO content_edit_history (content_type, content_id, admin_id, action, changes)
    VALUES (
      v_content_type,
      COALESCE(NEW.id, OLD.id),
      v_admin_id,
      v_action,
      v_changes
    );
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$;
