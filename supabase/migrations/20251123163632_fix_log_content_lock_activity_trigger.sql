/*
  # Fix log_content_lock_activity trigger

  1. Changes
    - Change `locked_by` to `admin_id` to match table schema
    - Update trigger to work correctly with content_lock_history table
*/

CREATE OR REPLACE FUNCTION log_content_lock_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  -- Only log if is_locked status changed
  IF (TG_OP = 'UPDATE' AND OLD.is_locked IS DISTINCT FROM NEW.is_locked) THEN
    INSERT INTO content_lock_history (
      content_type,
      content_id,
      action,
      admin_id,
      reason
    ) VALUES (
      CASE TG_TABLE_NAME 
        WHEN 'prompts' THEN 'prompt'
        WHEN 'learning_content' THEN 'learning_content'
        ELSE TG_TABLE_NAME
      END,
      NEW.id,
      CASE WHEN NEW.is_locked THEN 'locked' ELSE 'unlocked' END,
      NEW.locked_by,
      NEW.lock_reason
    );
  END IF;
  
  RETURN NEW;
END;
$$;
