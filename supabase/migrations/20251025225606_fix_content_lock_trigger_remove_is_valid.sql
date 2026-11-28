/*
  # Fix Content Lock Trigger - Remove is_valid Reference
  
  ## Summary
  Remove reference to non-existent 'is_valid' column from admin_sessions table
  in the log_content_lock_activity trigger function.
  
  ## Changes
  - Update trigger to only check expires_at for valid sessions
  - Remove is_valid check since column doesn't exist in admin_sessions
  
  ## Notes
  - This allows content lock/unlock to work without errors
  - Logging is optional and won't block the lock operation
*/

-- Fix the log function to remove is_valid reference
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
        NEW.id::text
      FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;
