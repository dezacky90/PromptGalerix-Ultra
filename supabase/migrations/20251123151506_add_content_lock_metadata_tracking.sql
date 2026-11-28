/*
  # Add Content Lock Metadata Tracking

  1. Schema Changes
    - Add `locked_at` (timestamptz) - Timestamp when content was locked
    - Add `locked_by` (uuid) - Admin ID who locked the content
    - Add `lock_reason` (text) - Optional reason for locking
    - Add columns to both `prompts` and `learning_content` tables

  2. New Tables
    - `content_lock_history`
      - `id` (uuid, primary key)
      - `content_type` (text) - 'prompt' or 'learning_content'
      - `content_id` (uuid) - Reference to content
      - `action` (text) - 'locked' or 'unlocked'
      - `admin_id` (uuid) - Admin who performed action
      - `reason` (text) - Reason for action
      - `created_at` (timestamptz)

  3. Functions
    - `bulk_lock_content` - Lock multiple items at once
    - `bulk_unlock_content` - Unlock multiple items at once
    - `get_lock_history` - Get lock history for content

  4. Security
    - Enable RLS on content_lock_history
    - Only admins can view lock history
    - Lock metadata only writable by admins
*/

-- Add lock metadata to prompts table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'locked_at'
  ) THEN
    ALTER TABLE prompts ADD COLUMN locked_at timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'locked_by'
  ) THEN
    ALTER TABLE prompts ADD COLUMN locked_by uuid REFERENCES admin_users(id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'lock_reason'
  ) THEN
    ALTER TABLE prompts ADD COLUMN lock_reason text;
  END IF;
END $$;

-- Add lock metadata to learning_content table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'locked_at'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN locked_at timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'locked_by'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN locked_by uuid REFERENCES admin_users(id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'lock_reason'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN lock_reason text;
  END IF;
END $$;

-- Create content lock history table
CREATE TABLE IF NOT EXISTS content_lock_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('prompt', 'learning_content')),
  content_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('locked', 'unlocked')),
  admin_id uuid REFERENCES admin_users(id),
  reason text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE content_lock_history ENABLE ROW LEVEL SECURITY;

-- Admins can view lock history
CREATE POLICY "Admins can view lock history"
  ON content_lock_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- System can insert lock history
CREATE POLICY "System can insert lock history"
  ON content_lock_history
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_lock_history_content ON content_lock_history(content_type, content_id);
CREATE INDEX IF NOT EXISTS idx_lock_history_admin ON content_lock_history(admin_id);
CREATE INDEX IF NOT EXISTS idx_lock_history_created ON content_lock_history(created_at DESC);

-- Function to bulk lock content
CREATE OR REPLACE FUNCTION bulk_lock_content(
  content_type text,
  content_ids uuid[],
  reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_updated_count integer := 0;
  v_content_id uuid;
BEGIN
  v_admin_id := auth.uid();
  
  -- Check if user is admin
  IF NOT EXISTS (
    SELECT 1 FROM admin_users WHERE id = v_admin_id
  ) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Only admins can lock content'
    );
  END IF;
  
  -- Lock content based on type
  IF content_type = 'prompt' THEN
    UPDATE prompts 
    SET 
      is_locked = true,
      locked_at = now(),
      locked_by = v_admin_id,
      lock_reason = reason
    WHERE id = ANY(content_ids) AND is_locked = false;
    
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    -- Log history for each locked item
    FOREACH v_content_id IN ARRAY content_ids
    LOOP
      INSERT INTO content_lock_history (content_type, content_id, action, admin_id, reason)
      VALUES ('prompt', v_content_id, 'locked', v_admin_id, reason);
    END LOOP;
    
  ELSIF content_type = 'learning_content' THEN
    UPDATE learning_content 
    SET 
      is_locked = true,
      locked_at = now(),
      locked_by = v_admin_id,
      lock_reason = reason
    WHERE id = ANY(content_ids) AND is_locked = false;
    
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    -- Log history for each locked item
    FOREACH v_content_id IN ARRAY content_ids
    LOOP
      INSERT INTO content_lock_history (content_type, content_id, action, admin_id, reason)
      VALUES ('learning_content', v_content_id, 'locked', v_admin_id, reason);
    END LOOP;
    
  ELSE
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid content type'
    );
  END IF;
  
  RETURN json_build_object(
    'success', true,
    'updated_count', v_updated_count,
    'message', format('%s items locked successfully', v_updated_count)
  );
END;
$$;

-- Function to bulk unlock content
CREATE OR REPLACE FUNCTION bulk_unlock_content(
  content_type text,
  content_ids uuid[],
  reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_updated_count integer := 0;
  v_content_id uuid;
BEGIN
  v_admin_id := auth.uid();
  
  -- Check if user is admin
  IF NOT EXISTS (
    SELECT 1 FROM admin_users WHERE id = v_admin_id
  ) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Only admins can unlock content'
    );
  END IF;
  
  -- Unlock content based on type
  IF content_type = 'prompt' THEN
    UPDATE prompts 
    SET 
      is_locked = false,
      locked_at = NULL,
      locked_by = NULL,
      lock_reason = NULL
    WHERE id = ANY(content_ids) AND is_locked = true;
    
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    -- Log history for each unlocked item
    FOREACH v_content_id IN ARRAY content_ids
    LOOP
      INSERT INTO content_lock_history (content_type, content_id, action, admin_id, reason)
      VALUES ('prompt', v_content_id, 'unlocked', v_admin_id, reason);
    END LOOP;
    
  ELSIF content_type = 'learning_content' THEN
    UPDATE learning_content 
    SET 
      is_locked = false,
      locked_at = NULL,
      locked_by = NULL,
      lock_reason = NULL
    WHERE id = ANY(content_ids) AND is_locked = true;
    
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    -- Log history for each unlocked item
    FOREACH v_content_id IN ARRAY content_ids
    LOOP
      INSERT INTO content_lock_history (content_type, content_id, action, admin_id, reason)
      VALUES ('learning_content', v_content_id, 'unlocked', v_admin_id, reason);
    END LOOP;
    
  ELSE
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid content type'
    );
  END IF;
  
  RETURN json_build_object(
    'success', true,
    'updated_count', v_updated_count,
    'message', format('%s items unlocked successfully', v_updated_count)
  );
END;
$$;

-- Function to get lock history
CREATE OR REPLACE FUNCTION get_lock_history(
  p_content_type text DEFAULT NULL,
  p_content_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  content_type text,
  content_id uuid,
  action text,
  admin_email text,
  reason text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Check if user is admin
  IF NOT EXISTS (
    SELECT 1 FROM admin_users WHERE admin_users.id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Only admins can view lock history';
  END IF;
  
  RETURN QUERY
  SELECT 
    clh.id,
    clh.content_type,
    clh.content_id,
    clh.action,
    au.email as admin_email,
    clh.reason,
    clh.created_at
  FROM content_lock_history clh
  LEFT JOIN admin_users au ON clh.admin_id = au.id
  WHERE 
    (p_content_type IS NULL OR clh.content_type = p_content_type)
    AND (p_content_id IS NULL OR clh.content_id = p_content_id)
  ORDER BY clh.created_at DESC
  LIMIT p_limit;
END;
$$;

-- Update existing trigger to track lock metadata
CREATE OR REPLACE FUNCTION log_content_lock_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF OLD.is_locked != NEW.is_locked THEN
    -- Automatically set locked_at and locked_by when locking
    IF NEW.is_locked = true AND NEW.locked_at IS NULL THEN
      NEW.locked_at := now();
      NEW.locked_by := auth.uid();
    END IF;
    
    -- Clear metadata when unlocking
    IF NEW.is_locked = false THEN
      NEW.locked_at := NULL;
      NEW.locked_by := NULL;
      NEW.lock_reason := NULL;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Apply trigger to prompts
DROP TRIGGER IF EXISTS prompts_lock_activity ON prompts;
CREATE TRIGGER prompts_lock_activity
  BEFORE UPDATE ON prompts
  FOR EACH ROW
  EXECUTE FUNCTION log_content_lock_activity();

-- Apply trigger to learning_content
DROP TRIGGER IF EXISTS learning_content_lock_activity ON learning_content;
CREATE TRIGGER learning_content_lock_activity
  BEFORE UPDATE ON learning_content
  FOR EACH ROW
  EXECUTE FUNCTION log_content_lock_activity();
