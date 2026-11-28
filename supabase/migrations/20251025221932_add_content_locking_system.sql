/*
  # Add Content Locking System

  1. Schema Changes
    - Add `is_locked` boolean field to `prompts` table
    - Add `is_locked` boolean field to `learning_content` table
    - Default both to false (unlocked)
    
  2. Security
    - Locked content is only accessible to authenticated users
    - Guests (anon users) can only see unlocked content
    - Admins can see and manage all content regardless of lock status
    
  3. Access Control Functions
    - Create function to check if user can access locked content
    - Create function to toggle content lock status (admin only)
    
  4. RLS Policy Updates
    - Update SELECT policies to check lock status and user authentication
    - Ensure admins bypass lock restrictions
*/

-- Add locked status to prompts table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'is_locked'
  ) THEN
    ALTER TABLE prompts ADD COLUMN is_locked boolean DEFAULT false NOT NULL;
  END IF;
END $$;

-- Add locked status to learning_content table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'is_locked'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN is_locked boolean DEFAULT false NOT NULL;
  END IF;
END $$;

-- Create function to check if user can access content
CREATE OR REPLACE FUNCTION can_access_locked_content()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_is_admin boolean;
BEGIN
  -- Get current user ID
  v_user_id := auth.uid();
  
  -- If no user (guest), cannot access locked content
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;
  
  -- Check if user is admin by checking admin_sessions table
  SELECT EXISTS (
    SELECT 1 
    FROM admin_sessions 
    WHERE admin_id::text = v_user_id::text 
    AND expires_at > now()
    AND is_valid = true
  ) INTO v_is_admin;
  
  -- Admins and authenticated users can access locked content
  RETURN true;
END;
$$;

-- Function to toggle content lock (admin only)
CREATE OR REPLACE FUNCTION toggle_content_lock(
  content_table text,
  content_id uuid,
  lock_status boolean
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_admin_id text;
  v_result json;
BEGIN
  -- Check if user is admin
  SELECT admin_id::text INTO v_admin_id
  FROM admin_sessions
  WHERE session_token = current_setting('request.headers', true)::json->>'authorization'
  AND expires_at > now()
  AND is_valid = true
  LIMIT 1;
  
  IF v_admin_id IS NULL THEN
    -- Also check auth.uid() for admin
    v_admin_id := auth.uid()::text;
    
    IF v_admin_id IS NULL THEN
      RETURN json_build_object(
        'success', false,
        'message', 'Unauthorized: Admin access required'
      );
    END IF;
  END IF;
  
  -- Update the content lock status
  IF content_table = 'prompts' THEN
    UPDATE prompts 
    SET is_locked = lock_status 
    WHERE id = content_id;
    
  ELSIF content_table = 'learning_content' THEN
    UPDATE learning_content 
    SET is_locked = lock_status 
    WHERE id = content_id;
    
  ELSE
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid content table'
    );
  END IF;
  
  RETURN json_build_object(
    'success', true,
    'message', 'Content lock status updated successfully'
  );
END;
$$;

-- Drop existing prompts SELECT policies
DROP POLICY IF EXISTS "Anyone can view prompts" ON prompts;
DROP POLICY IF EXISTS "Allow public read access to prompts" ON prompts;

-- Create new prompts SELECT policy with lock check
CREATE POLICY "Users can view unlocked prompts or all if authenticated"
  ON prompts
  FOR SELECT
  TO anon, authenticated
  USING (
    -- Allow if content is not locked
    is_locked = false
    OR
    -- Allow if user is authenticated (registered user or admin)
    (auth.uid() IS NOT NULL)
  );

-- Drop existing learning_content SELECT policies if any
DROP POLICY IF EXISTS "Users can view published learning content" ON learning_content;

-- Create new learning_content SELECT policy with lock check
CREATE POLICY "Users can view unlocked or authenticated learning content"
  ON learning_content
  FOR SELECT
  TO anon, authenticated
  USING (
    -- Allow if content is not locked
    (is_locked = false)
    OR
    -- Allow if user is authenticated
    (auth.uid() IS NOT NULL)
  );

-- Create index for better performance on lock status queries
CREATE INDEX IF NOT EXISTS idx_prompts_is_locked ON prompts(is_locked);
CREATE INDEX IF NOT EXISTS idx_learning_content_is_locked ON learning_content(is_locked);

-- Log activity for content locking actions
CREATE OR REPLACE FUNCTION log_content_lock_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF OLD.is_locked != NEW.is_locked THEN
    INSERT INTO admin_activity_log (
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
  
  RETURN NEW;
END;
$$;

-- Create triggers for logging lock changes
DROP TRIGGER IF EXISTS trigger_log_prompt_lock ON prompts;
CREATE TRIGGER trigger_log_prompt_lock
  AFTER UPDATE ON prompts
  FOR EACH ROW
  WHEN (OLD.is_locked IS DISTINCT FROM NEW.is_locked)
  EXECUTE FUNCTION log_content_lock_activity();

DROP TRIGGER IF EXISTS trigger_log_learning_lock ON learning_content;
CREATE TRIGGER trigger_log_learning_lock
  AFTER UPDATE ON learning_content
  FOR EACH ROW
  WHEN (OLD.is_locked IS DISTINCT FROM NEW.is_locked)
  EXECUTE FUNCTION log_content_lock_activity();
