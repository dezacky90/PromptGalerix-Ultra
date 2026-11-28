/*
  # Fix Content Lock Trigger - UUID Type Cast
  
  ## Summary
  Fix type mismatch in log_content_lock_activity trigger - affected_id should be uuid, not text.
  
  ## Changes
  - Cast NEW.id as uuid instead of text for affected_id column
  
  ## Notes
  - This fixes the type error when logging lock/unlock actions
*/

-- Fix the log function with correct uuid type
CREATE OR REPLACE FUNCTION log_content_lock_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF OLD.is_locked IS DISTINCT FROM NEW.is_locked THEN
    -- Only log if there's an active admin session
    IF EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1
    ) THEN
      INSERT INTO admin_activity_logs (
        admin_id,
        action_type,
        action_description,
        affected_table,
        affected_id
      )
      SELECT 
        admin_id,
        'content_lock',
        CASE 
          WHEN NEW.is_locked THEN 'Locked content: ' || NEW.title
          ELSE 'Unlocked content: ' || NEW.title
        END,
        TG_TABLE_NAME,
        NEW.id
      FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;
