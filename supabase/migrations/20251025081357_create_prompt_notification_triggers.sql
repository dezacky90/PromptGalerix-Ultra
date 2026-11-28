/*
  # Create Prompt Notification Triggers

  1. Overview
    This migration creates database triggers to automatically notify users when:
    - Admin creates new prompts
    
  2. Functions Created
    - `notify_users_new_prompt()` - Sends notifications when new prompt is added
    
  3. Triggers Created
    - `notify_new_prompt` - Fires after INSERT on prompts table
    
  4. Notification Details
    - Notifications are sent to ALL registered users (auth.users)
    - Each user gets an individual notification record
    - Notifications include title, message, type='new_prompt'
    - Users can view notifications in the app's Notifications page
    
  5. Security
    - Functions use SECURITY DEFINER to bypass RLS for creating notifications
    - Only triggered by actual database changes (INSERT)
    - Cannot be called directly by users
*/

-- Function to notify users when new prompt is added
CREATE OR REPLACE FUNCTION notify_users_new_prompt()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert notification for each registered user
  INSERT INTO notifications (user_id, type, title, message, related_id, is_read, created_at)
  SELECT 
    id,
    'new_prompt',
    'New Prompt Available! 🎨',
    'A new prompt "' || NEW.title || '" has been added to the gallery. Check it out!',
    NEW.id,
    false,
    now()
  FROM auth.users;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing trigger if it exists
DROP TRIGGER IF EXISTS notify_new_prompt ON prompts;

-- Create trigger for new prompts
CREATE TRIGGER notify_new_prompt
  AFTER INSERT ON prompts
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_new_prompt();
