/*
  # Fix Content Lock Trigger Table Name
  
  ## Summary
  Fix the log_content_lock_activity() trigger function to reference the correct table name.
  
  ## Changes
  - Update trigger function to use 'admin_activity_logs' instead of 'admin_activity_log'
  - This fixes the error when admins lock/unlock content
  
  ## Security
  - No changes to security policies
*/

-- Fix the log function to reference correct table name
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
      AND is_valid = true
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
        NEW.id::text
      FROM admin_sessions
      WHERE expires_at > now() 
      AND is_valid = true
      LIMIT 1;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;
