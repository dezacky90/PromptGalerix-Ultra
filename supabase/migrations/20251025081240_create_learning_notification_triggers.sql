/*
  # Create Learning Content Notification Triggers

  1. Overview
    This migration creates database triggers to automatically notify users when:
    - Admin creates new learning content (courses)
    - Admin creates new course series
    - Admin updates existing learning content
    
  2. Functions Created
    - `notify_users_new_learning()` - Sends notifications when new learning content is added
    - `notify_users_new_series()` - Sends notifications when new course series is created
    - `notify_users_learning_update()` - Sends notifications when learning content is updated
    
  3. Triggers Created
    - `notify_new_learning_content` - Fires after INSERT on learning_content table
    - `notify_new_course_series` - Fires after INSERT on course_series table
    - `notify_update_learning_content` - Fires after UPDATE on learning_content table
    
  4. Notification Details
    - Notifications are sent to ALL registered users (auth.users)
    - Each user gets an individual notification record
    - Notifications include title, message, type, and optional related_id
    - Users can view notifications in the app's Notifications page
    
  5. Security
    - Functions use SECURITY DEFINER to bypass RLS for creating notifications
    - Only triggered by actual database changes (INSERT/UPDATE)
    - Cannot be called directly by users
*/

-- Function to notify users when new learning content is added
CREATE OR REPLACE FUNCTION notify_users_new_learning()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert notification for each registered user
  INSERT INTO notifications (user_id, type, title, message, related_id, is_read, created_at)
  SELECT 
    id,
    'learning_update',
    'New Learning Content! 📚',
    'New course available: "' || NEW.title || '". Start learning now!',
    NEW.id,
    false,
    now()
  FROM auth.users;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to notify users when new course series is created
CREATE OR REPLACE FUNCTION notify_users_new_series()
RETURNS TRIGGER AS $$
BEGIN
  -- Only notify if series is published
  IF NEW.is_published = true THEN
    INSERT INTO notifications (user_id, type, title, message, related_id, is_read, created_at)
    SELECT 
      id,
      'learning_update',
      'New Course Series Available! 🎓',
      'New series: "' || NEW.title || '". Explore the courses now!',
      NEW.id,
      false,
      now()
    FROM auth.users;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to notify users when learning content is updated
CREATE OR REPLACE FUNCTION notify_users_learning_update()
RETURNS TRIGGER AS $$
BEGIN
  -- Only notify if title or content has changed significantly
  IF OLD.title != NEW.title OR OLD.description != NEW.description OR OLD.content != NEW.content THEN
    INSERT INTO notifications (user_id, type, title, message, related_id, is_read, created_at)
    SELECT 
      id,
      'learning_update',
      'Learning Content Updated 📖',
      'Course "' || NEW.title || '" has been updated with new content.',
      NEW.id,
      false,
      now()
    FROM auth.users;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Drop existing triggers if they exist
DROP TRIGGER IF EXISTS notify_new_learning_content ON learning_content;
DROP TRIGGER IF EXISTS notify_new_course_series ON course_series;
DROP TRIGGER IF EXISTS notify_update_learning_content ON learning_content;

-- Create trigger for new learning content
CREATE TRIGGER notify_new_learning_content
  AFTER INSERT ON learning_content
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_new_learning();

-- Create trigger for new course series
CREATE TRIGGER notify_new_course_series
  AFTER INSERT ON course_series
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_new_series();

-- Create trigger for learning content updates
CREATE TRIGGER notify_update_learning_content
  AFTER UPDATE ON learning_content
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_learning_update();
