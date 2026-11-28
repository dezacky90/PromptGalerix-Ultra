/*
  # Add Content Edit History Tracking

  1. New Tables
    - `content_edit_history`
      - `id` (uuid, primary key)
      - `content_type` (text) - 'prompt' or 'learning_content'
      - `content_id` (uuid) - Reference to content
      - `admin_id` (uuid) - Admin who made the edit
      - `action` (text) - 'created', 'updated', 'deleted'
      - `changes` (jsonb) - What changed
      - `created_at` (timestamptz)

    - `content_edit_sessions`
      - `id` (uuid, primary key)
      - `content_type` (text)
      - `content_id` (uuid)
      - `admin_id` (uuid)
      - `started_at` (timestamptz)
      - `last_activity` (timestamptz)
      - `is_active` (boolean)

  2. Functions
    - `start_edit_session` - Start editing session
    - `end_edit_session` - End editing session
    - `check_edit_session` - Check if content is being edited
    - `cleanup_stale_sessions` - Auto-cleanup sessions after 30 min

  3. Security
    - Enable RLS on both tables
    - Only admins can access edit history and sessions
*/

-- Create content edit history table
CREATE TABLE IF NOT EXISTS content_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('prompt', 'learning_content', 'event')),
  content_id uuid NOT NULL,
  admin_id uuid REFERENCES admin_users(id),
  action text NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
  changes jsonb,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE content_edit_history ENABLE ROW LEVEL SECURITY;

-- Admins can view edit history
CREATE POLICY "Admins can view edit history"
  ON content_edit_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- System can insert edit history
CREATE POLICY "System can insert edit history"
  ON content_edit_history
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Create content edit sessions table
CREATE TABLE IF NOT EXISTS content_edit_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('prompt', 'learning_content', 'event')),
  content_id uuid NOT NULL,
  admin_id uuid REFERENCES admin_users(id) NOT NULL,
  started_at timestamptz DEFAULT now(),
  last_activity timestamptz DEFAULT now(),
  is_active boolean DEFAULT true,
  UNIQUE(content_type, content_id, admin_id)
);

ALTER TABLE content_edit_sessions ENABLE ROW LEVEL SECURITY;

-- Admins can view all edit sessions
CREATE POLICY "Admins can view edit sessions"
  ON content_edit_sessions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Admins can manage their own sessions
CREATE POLICY "Admins can manage own sessions"
  ON content_edit_sessions
  FOR ALL
  TO authenticated
  USING (admin_id = auth.uid())
  WITH CHECK (admin_id = auth.uid());

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_edit_history_content ON content_edit_history(content_type, content_id);
CREATE INDEX IF NOT EXISTS idx_edit_history_admin ON content_edit_history(admin_id);
CREATE INDEX IF NOT EXISTS idx_edit_history_created ON content_edit_history(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_edit_sessions_content ON content_edit_sessions(content_type, content_id);
CREATE INDEX IF NOT EXISTS idx_edit_sessions_active ON content_edit_sessions(is_active) WHERE is_active = true;

-- Function to start edit session
CREATE OR REPLACE FUNCTION start_edit_session(
  p_content_type text,
  p_content_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_existing_admin_id uuid;
  v_existing_started_at timestamptz;
  v_session_id uuid;
BEGIN
  v_admin_id := auth.uid();
  
  -- Check if user is admin
  IF NOT EXISTS (
    SELECT 1 FROM admin_users WHERE id = v_admin_id
  ) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Only admins can start edit sessions'
    );
  END IF;
  
  -- Check for existing active sessions from other admins
  SELECT admin_id, started_at INTO v_existing_admin_id, v_existing_started_at
  FROM content_edit_sessions
  WHERE content_type = p_content_type
    AND content_id = p_content_id
    AND is_active = true
    AND admin_id != v_admin_id
    AND last_activity > (now() - interval '30 minutes')
  LIMIT 1;
  
  IF FOUND THEN
    -- Another admin is editing
    RETURN json_build_object(
      'success', false,
      'message', 'Content is currently being edited by another admin',
      'editing_admin_id', v_existing_admin_id,
      'started_at', v_existing_started_at
    );
  END IF;
  
  -- Insert or update session
  INSERT INTO content_edit_sessions (content_type, content_id, admin_id)
  VALUES (p_content_type, p_content_id, v_admin_id)
  ON CONFLICT (content_type, content_id, admin_id)
  DO UPDATE SET
    is_active = true,
    started_at = now(),
    last_activity = now()
  RETURNING id INTO v_session_id;
  
  RETURN json_build_object(
    'success', true,
    'session_id', v_session_id,
    'message', 'Edit session started'
  );
END;
$$;

-- Function to end edit session
CREATE OR REPLACE FUNCTION end_edit_session(
  p_content_type text,
  p_content_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  v_admin_id := auth.uid();
  
  UPDATE content_edit_sessions
  SET is_active = false
  WHERE content_type = p_content_type
    AND content_id = p_content_id
    AND admin_id = v_admin_id
    AND is_active = true;
  
  RETURN json_build_object(
    'success', true,
    'message', 'Edit session ended'
  );
END;
$$;

-- Function to check edit session
CREATE OR REPLACE FUNCTION check_edit_session(
  p_content_type text,
  p_content_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_locked_by_id uuid;
  v_locked_by_email text;
  v_session_started timestamptz;
  v_session_activity timestamptz;
BEGIN
  v_admin_id := auth.uid();
  
  -- Check if user is admin
  IF NOT EXISTS (
    SELECT 1 FROM admin_users WHERE id = v_admin_id
  ) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Only admins can check edit sessions'
    );
  END IF;
  
  -- Check for active sessions from other admins
  SELECT ces.admin_id, au.email, ces.started_at, ces.last_activity
  INTO v_locked_by_id, v_locked_by_email, v_session_started, v_session_activity
  FROM content_edit_sessions ces
  LEFT JOIN admin_users au ON ces.admin_id = au.id
  WHERE ces.content_type = p_content_type
    AND ces.content_id = p_content_id
    AND ces.is_active = true
    AND ces.admin_id != v_admin_id
    AND ces.last_activity > (now() - interval '30 minutes')
  LIMIT 1;
  
  IF FOUND THEN
    RETURN json_build_object(
      'success', true,
      'is_locked', true,
      'locked_by', v_locked_by_email,
      'started_at', v_session_started,
      'last_activity', v_session_activity
    );
  ELSE
    RETURN json_build_object(
      'success', true,
      'is_locked', false
    );
  END IF;
END;
$$;

-- Function to cleanup stale sessions
CREATE OR REPLACE FUNCTION cleanup_stale_sessions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated_count integer;
BEGIN
  UPDATE content_edit_sessions
  SET is_active = false
  WHERE is_active = true
    AND last_activity < (now() - interval '30 minutes');
  
  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  
  RETURN v_updated_count;
END;
$$;

-- Trigger to log content changes
CREATE OR REPLACE FUNCTION log_content_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_action text;
  v_changes jsonb;
  v_content_type text;
BEGIN
  -- Determine content type from table name
  v_content_type := TG_TABLE_NAME;
  IF v_content_type = 'prompts' THEN
    v_content_type := 'prompt';
  END IF;
  
  -- Determine action
  IF (TG_OP = 'INSERT') THEN
    v_action := 'created';
    v_changes := to_jsonb(NEW);
  ELSIF (TG_OP = 'UPDATE') THEN
    v_action := 'updated';
    -- Only log changed fields
    v_changes := jsonb_build_object(
      'old', to_jsonb(OLD),
      'new', to_jsonb(NEW)
    );
  ELSIF (TG_OP = 'DELETE') THEN
    v_action := 'deleted';
    v_changes := to_jsonb(OLD);
  END IF;
  
  -- Insert edit history
  INSERT INTO content_edit_history (content_type, content_id, admin_id, action, changes)
  VALUES (
    v_content_type,
    COALESCE(NEW.id, OLD.id),
    auth.uid(),
    v_action,
    v_changes
  );
  
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Apply trigger to prompts
DROP TRIGGER IF EXISTS prompts_edit_history ON prompts;
CREATE TRIGGER prompts_edit_history
  AFTER INSERT OR UPDATE OR DELETE ON prompts
  FOR EACH ROW
  EXECUTE FUNCTION log_content_changes();

-- Apply trigger to learning_content
DROP TRIGGER IF EXISTS learning_content_edit_history ON learning_content;
CREATE TRIGGER learning_content_edit_history
  AFTER INSERT OR UPDATE OR DELETE ON learning_content
  FOR EACH ROW
  EXECUTE FUNCTION log_content_changes();
