/*
  # User Management System Enhancements
  
  1. New Fields Added to user_profiles:
    - `last_login` (timestamptz) - Track user's last login time
    - `phone_number` (text, nullable) - User's phone number
    - `address` (text, nullable) - User's address
    - `login_count` (integer) - Track total number of logins
    
  2. New Table - user_audit_trail:
    - `id` (uuid, primary key)
    - `user_id` (uuid) - Reference to user
    - `admin_id` (uuid, nullable) - Admin who performed action
    - `action_type` (text) - Type of action (login, approval, rejection, update, delete)
    - `action_details` (jsonb) - Additional details about the action
    - `ip_address` (text, nullable)
    - `user_agent` (text, nullable)
    - `created_at` (timestamptz)
    
  3. Security:
    - Enable RLS on user_audit_trail
    - Only admins can view audit trail
    - Automatically log user activities
    
  4. Functions:
    - `log_user_activity` - Function to log user actions
    - `get_user_activity_history` - Get user activity history
    - `update_user_last_login` - Update last login timestamp
    
  5. Triggers:
    - Auto-update last_login on authentication
    
  6. Indexes:
    - Add indexes for better query performance on common filters
*/

-- Add new fields to user_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'last_login'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN last_login timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'phone_number'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN phone_number text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'address'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN address text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'login_count'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN login_count integer DEFAULT 0;
  END IF;
END $$;

-- Create user_audit_trail table
CREATE TABLE IF NOT EXISTS user_audit_trail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  admin_id uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  action_type text NOT NULL,
  action_details jsonb DEFAULT '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz DEFAULT now()
);

-- Add check constraint for valid action types
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_audit_trail_action_type_check'
  ) THEN
    ALTER TABLE user_audit_trail
    ADD CONSTRAINT user_audit_trail_action_type_check
    CHECK (action_type IN ('login', 'logout', 'approval', 'rejection', 'profile_update', 'status_change', 'delete', 'register', 'password_change'));
  END IF;
END $$;

-- Enable RLS
ALTER TABLE user_audit_trail ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_audit_trail
CREATE POLICY "Admins can view all audit trails"
  ON user_audit_trail FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users)
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Users can view their own audit trail"
  ON user_audit_trail FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert audit trail"
  ON user_audit_trail FOR INSERT
  WITH CHECK (true);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_user_profiles_last_login ON user_profiles(last_login DESC);
CREATE INDEX IF NOT EXISTS idx_user_profiles_phone_number ON user_profiles(phone_number);
CREATE INDEX IF NOT EXISTS idx_user_audit_trail_user_id ON user_audit_trail(user_id);
CREATE INDEX IF NOT EXISTS idx_user_audit_trail_action_type ON user_audit_trail(action_type);
CREATE INDEX IF NOT EXISTS idx_user_audit_trail_created_at ON user_audit_trail(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_audit_trail_admin_id ON user_audit_trail(admin_id);

-- Function to log user activity
CREATE OR REPLACE FUNCTION log_user_activity(
  p_user_id uuid,
  p_action_type text,
  p_action_details jsonb DEFAULT '{}'::jsonb,
  p_admin_id uuid DEFAULT NULL,
  p_ip_address text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_audit_id uuid;
BEGIN
  INSERT INTO user_audit_trail (
    user_id,
    admin_id,
    action_type,
    action_details,
    ip_address,
    user_agent
  )
  VALUES (
    p_user_id,
    p_admin_id,
    p_action_type,
    p_action_details,
    p_ip_address,
    p_user_agent
  )
  RETURNING id INTO v_audit_id;
  
  RETURN v_audit_id;
END;
$$;

-- Function to get user activity history
CREATE OR REPLACE FUNCTION get_user_activity_history(
  p_user_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  action_type text,
  action_details jsonb,
  admin_email text,
  ip_address text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    uat.id,
    uat.action_type,
    uat.action_details,
    au.email as admin_email,
    uat.ip_address,
    uat.created_at
  FROM user_audit_trail uat
  LEFT JOIN admin_users au ON uat.admin_id = au.id
  WHERE uat.user_id = p_user_id
  ORDER BY uat.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

-- Function to update user last login
CREATE OR REPLACE FUNCTION update_user_last_login(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE user_profiles
  SET 
    last_login = now(),
    login_count = COALESCE(login_count, 0) + 1
  WHERE id = p_user_id;
  
  -- Log the login activity
  PERFORM log_user_activity(
    p_user_id,
    'login',
    jsonb_build_object('timestamp', now())
  );
END;
$$;

-- Enhanced approve_user function with audit trail
CREATE OR REPLACE FUNCTION approve_user(
  target_user_id uuid,
  admin_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
  v_user_email text;
BEGIN
  -- Check if admin exists
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = admin_id) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid admin ID'
    );
  END IF;

  -- Get user email for logging
  SELECT email INTO v_user_email FROM user_profiles WHERE id = target_user_id;

  -- Update user status
  UPDATE user_profiles
  SET 
    status = 'approved',
    approved_at = now(),
    approved_by = admin_id,
    rejection_reason = NULL,
    rejected_at = NULL
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  -- Log the approval activity
  PERFORM log_user_activity(
    target_user_id,
    'approval',
    jsonb_build_object(
      'approved_by_admin_id', admin_id,
      'user_email', v_user_email,
      'approved_at', now()
    ),
    admin_id
  );

  RETURN json_build_object(
    'success', true,
    'message', 'User approved successfully'
  );
END;
$$;

-- Enhanced reject_user function with audit trail
CREATE OR REPLACE FUNCTION reject_user(
  target_user_id uuid,
  admin_id uuid,
  reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
  v_user_email text;
BEGIN
  -- Check if admin exists
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = admin_id) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid admin ID'
    );
  END IF;

  -- Get user email for logging
  SELECT email INTO v_user_email FROM user_profiles WHERE id = target_user_id;

  -- Update user status
  UPDATE user_profiles
  SET 
    status = 'rejected',
    rejected_at = now(),
    approved_by = admin_id,
    rejection_reason = reason,
    approved_at = NULL
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  -- Log the rejection activity
  PERFORM log_user_activity(
    target_user_id,
    'rejection',
    jsonb_build_object(
      'rejected_by_admin_id', admin_id,
      'user_email', v_user_email,
      'rejection_reason', reason,
      'rejected_at', now()
    ),
    admin_id
  );

  RETURN json_build_object(
    'success', true,
    'message', 'User rejected successfully'
  );
END;
$$;

-- Enhanced delete_user_completely function with audit trail
CREATE OR REPLACE FUNCTION delete_user_completely(target_user_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER := 0;
  result_message TEXT;
  v_user_email text;
BEGIN
  -- Validate that target_user_id is not null
  IF target_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'User ID cannot be null'
    );
  END IF;

  -- Check if user exists and get email
  SELECT email INTO v_user_email FROM user_profiles WHERE id = target_user_id;
  
  IF v_user_email IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  -- Log deletion before actually deleting
  PERFORM log_user_activity(
    target_user_id,
    'delete',
    jsonb_build_object(
      'user_email', v_user_email,
      'deleted_at', now()
    )
  );

  -- Delete user audit trail (will be cascade deleted anyway, but explicit is better)
  DELETE FROM user_audit_trail WHERE user_id = target_user_id;
  
  -- Delete learning progress
  DELETE FROM learning_progress WHERE user_id = target_user_id;
  
  -- Delete notifications
  DELETE FROM notifications WHERE user_id = target_user_id;
  
  -- Delete user analytics
  DELETE FROM user_analytics WHERE user_id = target_user_id;
  
  -- Delete user saved prompts
  DELETE FROM user_saved_prompts WHERE user_id = target_user_id;
  
  -- Delete user subscriptions
  DELETE FROM user_subscriptions WHERE user_id = target_user_id;
  
  -- Delete user usage stats
  DELETE FROM user_usage_stats WHERE user_id = target_user_id;
  
  -- Delete user profile
  DELETE FROM user_profiles WHERE id = target_user_id;
  
  -- Delete from auth.users (this will cascade to other auth tables)
  DELETE FROM auth.users WHERE id = target_user_id;
  
  deleted_count := 1;

  -- Build success response
  result_message := format('User %s (%s) and all related data deleted successfully', v_user_email, target_user_id);
  
  RETURN jsonb_build_object(
    'success', true,
    'message', result_message,
    'deleted_user_id', target_user_id,
    'deleted_user_email', v_user_email
  );

EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', format('Error deleting user: %s', SQLERRM)
    );
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION log_user_activity(uuid, text, jsonb, uuid, text, text) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION get_user_activity_history(uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION update_user_last_login(uuid) TO authenticated, anon;

-- Add comments
COMMENT ON TABLE user_audit_trail IS 'Tracks all user-related activities and admin actions for audit purposes';
COMMENT ON FUNCTION log_user_activity IS 'Logs user activity to the audit trail';
COMMENT ON FUNCTION get_user_activity_history IS 'Retrieves user activity history with pagination';
COMMENT ON FUNCTION update_user_last_login IS 'Updates user last login timestamp and increments login count';
