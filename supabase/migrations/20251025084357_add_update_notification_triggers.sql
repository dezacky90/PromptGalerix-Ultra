/*
  # Add UPDATE Notification Triggers for Prompts and Course Series

  1. Overview
    This migration adds database triggers to notify users when admin UPDATES existing content:
    - Admin updates existing prompts
    - Admin updates existing course series
    
  2. Functions Created
    - `notify_users_prompt_update()` - Sends notifications when prompt is updated
    - `notify_users_series_update()` - Sends notifications when series is updated
    
  3. Triggers Created
    - `notify_update_prompt` - Fires after UPDATE on prompts table
    - `notify_update_course_series` - Fires after UPDATE on course_series table
    
  4. Notification Behavior
    - Only triggers if significant changes are made (title, content, description)
    - Prevents notification spam from minor updates
    - Notifications include updated content title
    
  5. Security
    - Functions use SECURITY DEFINER to bypass RLS
    - Only triggered by actual database UPDATE operations
*/

-- Function to notify users when prompt is updated
CREATE OR REPLACE FUNCTION notify_users_prompt_update()
RETURNS TRIGGER AS $$
BEGIN
  -- Only notify if title or content has changed
  IF OLD.title != NEW.title OR OLD.content != NEW.content THEN
    INSERT INTO notifications (user_id, type, title, message, related_id, is_read, created_at)
    SELECT 
      id,
      'new_prompt',
      'Prompt Updated! ✨',
      'The prompt "' || NEW.title || '" has been updated with new content.',
      NEW.id,
      false,
      now()
    FROM auth.users;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to notify users when course series is updated
CREATE OR REPLACE FUNCTION notify_users_series_update()
RETURNS TRIGGER AS $$
BEGIN
  -- Only notify if title or description has changed and series is published
  IF (OLD.title != NEW.title OR OLD.description != NEW.description) AND NEW.is_published = true THEN
    INSERT INTO notifications (user_id, type, title, message, related_id, is_read, created_at)
    SELECT 
      id,
      'learning_update',
      'Course Series Updated! 📚',
      'The series "' || NEW.title || '" has been updated with new information.',
      NEW.id,
      false,
      now()
    FROM auth.users;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing triggers if they exist
DROP TRIGGER IF EXISTS notify_update_prompt ON prompts;
DROP TRIGGER IF EXISTS notify_update_course_series ON course_series;

-- Create trigger for prompt updates
CREATE TRIGGER notify_update_prompt
  AFTER UPDATE ON prompts
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_prompt_update();

-- Create trigger for course series updates
CREATE TRIGGER notify_update_course_series
  AFTER UPDATE ON course_series
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_series_update();
