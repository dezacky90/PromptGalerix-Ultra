/*
  # Create Notifications System

  1. New Tables
    - `notifications`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key) - Links to user_profiles
      - `title` (text) - Notification title
      - `message` (text) - Notification message content
      - `type` (text) - Type: new_prompt, learning_update, system
      - `is_read` (boolean) - Read status
      - `link_url` (text, nullable) - Optional link to related content
      - `created_at` (timestamptz) - When notification was created

  2. Security
    - Enable RLS on notifications table
    - Users can only read their own notifications
    - Users can update their own notifications (mark as read)
    - Users can delete their own notifications
    - System can insert notifications for all users

  3. Functions
    - Function to create notifications for all users
    - Function to create notification for specific user
    - Trigger to notify users when admin uploads new prompt
    - Trigger to notify users when admin adds/updates learning content

  4. Notes
    - Notifications are in-app only
    - Real-time subscriptions will be set up in frontend
    - Admin actions automatically trigger user notifications
*/

-- Create notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'system',
  is_read boolean DEFAULT false,
  link_url text,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own notifications"
  ON notifications
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON notifications
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notifications"
  ON notifications
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert notifications"
  ON notifications
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);

-- Function to create notification for all users
CREATE OR REPLACE FUNCTION create_notification_for_all_users(
  p_title text,
  p_message text,
  p_type text,
  p_link_url text DEFAULT NULL
)
RETURNS void AS $$
BEGIN
  INSERT INTO notifications (user_id, title, message, type, link_url)
  SELECT 
    id,
    p_title,
    p_message,
    p_type,
    p_link_url
  FROM user_profiles
  WHERE EXISTS (
    SELECT 1 FROM user_preferences
    WHERE user_preferences.user_id = user_profiles.id
    AND (
      (p_type = 'new_prompt' AND user_preferences.notification_new_prompts = true) OR
      (p_type = 'learning_update' AND user_preferences.notification_learning_updates = true) OR
      (p_type = 'system' AND user_preferences.notification_system = true)
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to notify users when new prompt is added
CREATE OR REPLACE FUNCTION notify_users_new_prompt()
RETURNS TRIGGER AS $$
BEGIN
  PERFORM create_notification_for_all_users(
    'New Prompt Available! 🎨',
    'A new prompt "' || NEW.title || '" has been added to the gallery. Check it out!',
    'new_prompt',
    '/home'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to notify users when learning content is added/updated
CREATE OR REPLACE FUNCTION notify_users_learning_update()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM create_notification_for_all_users(
      'New Learning Content! 📚',
      'New course available: "' || NEW.title || '". Start learning now!',
      'learning_update',
      '/learning'
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.title != NEW.title THEN
    PERFORM create_notification_for_all_users(
      'Learning Content Updated 📖',
      'Course "' || NEW.title || '" has been updated with new content.',
      'learning_update',
      '/learning'
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for new prompts
DROP TRIGGER IF EXISTS notify_new_prompt ON prompts;
CREATE TRIGGER notify_new_prompt
  AFTER INSERT ON prompts
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_new_prompt();

-- Trigger for learning content
DROP TRIGGER IF EXISTS notify_learning_content ON learning_content;
CREATE TRIGGER notify_learning_content
  AFTER INSERT OR UPDATE ON learning_content
  FOR EACH ROW
  EXECUTE FUNCTION notify_users_learning_update();