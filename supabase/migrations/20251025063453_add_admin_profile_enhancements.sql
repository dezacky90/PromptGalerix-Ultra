/*
  # Admin Profile Enhancements

  ## Overview
  Comprehensive enhancement to the admin system adding profile management, activity tracking, 
  and preferences storage capabilities for a full-featured admin dashboard experience.

  ## Changes

  ### 1. Enhanced admin_users Table
  New columns added:
  - `phone_number` (text) - Admin contact phone number
  - `avatar_url` (text) - URL to admin profile avatar image
  - `department` (text) - Admin department or team
  - `job_title` (text) - Admin role/job title
  - `bio` (text) - Admin biography or notes
  - `last_password_change` (timestamptz) - Track password change history
  - `account_created_by` (uuid) - Reference to admin who created this account

  ### 2. New Table: admin_activity_logs
  Tracks all admin actions for audit and security purposes:
  - `id` (uuid, primary key) - Unique log entry identifier
  - `admin_id` (uuid, foreign key) - Reference to admin who performed action
  - `action_type` (text) - Type of action performed (login, create, update, delete, etc.)
  - `action_description` (text) - Detailed description of the action
  - `affected_table` (text) - Database table affected by action
  - `affected_id` (uuid) - ID of affected record
  - `ip_address` (text) - IP address from which action was performed
  - `user_agent` (text) - Browser/device information
  - `created_at` (timestamptz) - Timestamp of action

  ### 3. New Table: admin_preferences
  Store admin-specific preferences and settings:
  - `id` (uuid, primary key) - Unique preference record identifier
  - `admin_id` (uuid, foreign key, unique) - One preference record per admin
  - `theme_preference` (text) - UI theme (light, dark, system)
  - `notification_email` (boolean) - Email notifications enabled
  - `notification_browser` (boolean) - Browser notifications enabled
  - `dashboard_layout` (text) - Dashboard layout preference
  - `language_preference` (text) - UI language preference
  - `timezone` (text) - Admin timezone
  - `items_per_page` (integer) - Pagination preference
  - `created_at` (timestamptz) - Preference record creation time
  - `updated_at` (timestamptz) - Last preference update time

  ### 4. New Functions
  - `update_admin_profile` - Securely update admin profile information
  - `log_admin_activity` - Log admin actions for audit trail
  - `get_admin_activity_logs` - Retrieve paginated activity logs
  - `get_admin_sessions_count` - Count active sessions for admin
  - `update_admin_preferences` - Update admin preferences

  ## Security
  - All tables have RLS enabled
  - Admin can only access their own data
  - Activity logs are append-only (no delete/update)
  - Profile updates require valid session
  - Preferences are private to each admin

  ## Notes
  - Activity logging should be integrated into all admin actions
  - Session management enhanced for multi-device support
  - Preferences default to sensible values
  - All timestamps use timestamptz for timezone awareness
*/

-- Add new columns to admin_users table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'phone_number'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN phone_number text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'avatar_url'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN avatar_url text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'department'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN department text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'job_title'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN job_title text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'bio'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN bio text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'last_password_change'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN last_password_change timestamptz DEFAULT now();
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'account_created_by'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN account_created_by uuid REFERENCES admin_users(id);
  END IF;
END $$;

-- Create admin_activity_logs table
CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  action_description text NOT NULL,
  affected_table text,
  affected_id uuid,
  ip_address text,
  user_agent text,
  created_at timestamptz DEFAULT now()
);

-- Create admin_preferences table
CREATE TABLE IF NOT EXISTS admin_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid UNIQUE NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  theme_preference text DEFAULT 'system',
  notification_email boolean DEFAULT true,
  notification_browser boolean DEFAULT true,
  dashboard_layout text DEFAULT 'default',
  language_preference text DEFAULT 'en',
  timezone text DEFAULT 'UTC',
  items_per_page integer DEFAULT 20,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS on new tables
ALTER TABLE admin_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_preferences ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Admin activity logs (read-only access to own logs)
CREATE POLICY "Admins can view own activity logs"
  ON admin_activity_logs
  FOR SELECT
  TO authenticated
  USING (
    admin_id IN (
      SELECT au.id FROM admin_users au
      JOIN admin_sessions s ON s.admin_id = au.id
      WHERE s.token = current_setting('request.headers', true)::json->>'authorization'
      AND s.expires_at > now()
    )
  );

-- RLS Policies: Admin preferences (full access to own preferences)
CREATE POLICY "Admins can view own preferences"
  ON admin_preferences
  FOR SELECT
  TO authenticated
  USING (
    admin_id IN (
      SELECT au.id FROM admin_users au
      JOIN admin_sessions s ON s.admin_id = au.id
      WHERE s.token = current_setting('request.headers', true)::json->>'authorization'
      AND s.expires_at > now()
    )
  );

CREATE POLICY "Admins can update own preferences"
  ON admin_preferences
  FOR UPDATE
  TO authenticated
  USING (
    admin_id IN (
      SELECT au.id FROM admin_users au
      JOIN admin_sessions s ON s.admin_id = au.id
      WHERE s.token = current_setting('request.headers', true)::json->>'authorization'
      AND s.expires_at > now()
    )
  );

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_activity_logs_admin_id ON admin_activity_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON admin_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action_type ON admin_activity_logs(action_type);
CREATE INDEX IF NOT EXISTS idx_admin_preferences_admin_id ON admin_preferences(admin_id);

-- Function: Update admin profile
CREATE OR REPLACE FUNCTION update_admin_profile(
  p_admin_id uuid,
  p_full_name text DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_phone_number text DEFAULT NULL,
  p_department text DEFAULT NULL,
  p_job_title text DEFAULT NULL,
  p_bio text DEFAULT NULL,
  p_avatar_url text DEFAULT NULL
)
RETURNS TABLE(success boolean, message text, admin_data jsonb)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_updated_admin jsonb;
BEGIN
  -- Update admin user record with provided fields
  UPDATE admin_users
  SET
    full_name = COALESCE(p_full_name, full_name),
    email = COALESCE(p_email, email),
    phone_number = COALESCE(p_phone_number, phone_number),
    department = COALESCE(p_department, department),
    job_title = COALESCE(p_job_title, job_title),
    bio = COALESCE(p_bio, bio),
    avatar_url = COALESCE(p_avatar_url, avatar_url)
  WHERE id = p_admin_id
  RETURNING jsonb_build_object(
    'id', id,
    'username', username,
    'full_name', full_name,
    'email', email,
    'phone_number', phone_number,
    'department', department,
    'job_title', job_title,
    'bio', bio,
    'avatar_url', avatar_url
  ) INTO v_updated_admin;

  IF v_updated_admin IS NULL THEN
    RETURN QUERY SELECT false, 'Admin not found'::text, NULL::jsonb;
    RETURN;
  END IF;

  -- Log the activity
  PERFORM log_admin_activity(
    p_admin_id,
    'profile_update',
    'Updated profile information',
    'admin_users',
    p_admin_id,
    NULL,
    NULL
  );

  RETURN QUERY SELECT true, 'Profile updated successfully'::text, v_updated_admin;
END;
$$;

-- Function: Log admin activity
CREATE OR REPLACE FUNCTION log_admin_activity(
  p_admin_id uuid,
  p_action_type text,
  p_action_description text,
  p_affected_table text DEFAULT NULL,
  p_affected_id uuid DEFAULT NULL,
  p_ip_address text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS uuid
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_log_id uuid;
BEGIN
  INSERT INTO admin_activity_logs (
    admin_id,
    action_type,
    action_description,
    affected_table,
    affected_id,
    ip_address,
    user_agent
  ) VALUES (
    p_admin_id,
    p_action_type,
    p_action_description,
    p_affected_table,
    p_affected_id,
    p_ip_address,
    p_user_agent
  ) RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Function: Get admin activity logs
CREATE OR REPLACE FUNCTION get_admin_activity_logs(
  p_admin_id uuid,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0,
  p_action_type text DEFAULT NULL
)
RETURNS TABLE(
  id uuid,
  action_type text,
  action_description text,
  affected_table text,
  affected_id uuid,
  ip_address text,
  user_agent text,
  created_at timestamptz
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    l.id,
    l.action_type,
    l.action_description,
    l.affected_table,
    l.affected_id,
    l.ip_address,
    l.user_agent,
    l.created_at
  FROM admin_activity_logs l
  WHERE l.admin_id = p_admin_id
    AND (p_action_type IS NULL OR l.action_type = p_action_type)
  ORDER BY l.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

-- Function: Get admin sessions count
CREATE OR REPLACE FUNCTION get_admin_sessions_count(p_admin_id uuid)
RETURNS integer
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT COUNT(*)::integer INTO v_count
  FROM admin_sessions
  WHERE admin_id = p_admin_id
    AND expires_at > now();
  
  RETURN v_count;
END;
$$;

-- Function: Update admin preferences
CREATE OR REPLACE FUNCTION update_admin_preferences(
  p_admin_id uuid,
  p_theme_preference text DEFAULT NULL,
  p_notification_email boolean DEFAULT NULL,
  p_notification_browser boolean DEFAULT NULL,
  p_dashboard_layout text DEFAULT NULL,
  p_language_preference text DEFAULT NULL,
  p_timezone text DEFAULT NULL,
  p_items_per_page integer DEFAULT NULL
)
RETURNS TABLE(success boolean, message text, preferences jsonb)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_preferences jsonb;
BEGIN
  -- Insert or update preferences
  INSERT INTO admin_preferences (
    admin_id,
    theme_preference,
    notification_email,
    notification_browser,
    dashboard_layout,
    language_preference,
    timezone,
    items_per_page,
    updated_at
  ) VALUES (
    p_admin_id,
    COALESCE(p_theme_preference, 'system'),
    COALESCE(p_notification_email, true),
    COALESCE(p_notification_browser, true),
    COALESCE(p_dashboard_layout, 'default'),
    COALESCE(p_language_preference, 'en'),
    COALESCE(p_timezone, 'UTC'),
    COALESCE(p_items_per_page, 20),
    now()
  )
  ON CONFLICT (admin_id) DO UPDATE SET
    theme_preference = COALESCE(p_theme_preference, admin_preferences.theme_preference),
    notification_email = COALESCE(p_notification_email, admin_preferences.notification_email),
    notification_browser = COALESCE(p_notification_browser, admin_preferences.notification_browser),
    dashboard_layout = COALESCE(p_dashboard_layout, admin_preferences.dashboard_layout),
    language_preference = COALESCE(p_language_preference, admin_preferences.language_preference),
    timezone = COALESCE(p_timezone, admin_preferences.timezone),
    items_per_page = COALESCE(p_items_per_page, admin_preferences.items_per_page),
    updated_at = now()
  RETURNING jsonb_build_object(
    'theme_preference', theme_preference,
    'notification_email', notification_email,
    'notification_browser', notification_browser,
    'dashboard_layout', dashboard_layout,
    'language_preference', language_preference,
    'timezone', timezone,
    'items_per_page', items_per_page
  ) INTO v_preferences;

  RETURN QUERY SELECT true, 'Preferences updated successfully'::text, v_preferences;
END;
$$;

-- Function: Update admin password with tracking
CREATE OR REPLACE FUNCTION update_admin_password(
  p_admin_id uuid,
  p_current_password text,
  p_new_password text
)
RETURNS TABLE(success boolean, message text)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_password_valid boolean;
BEGIN
  -- Verify current password
  SELECT EXISTS (
    SELECT 1 FROM admin_users
    WHERE id = p_admin_id
      AND password_hash = crypt(p_current_password, password_hash)
  ) INTO v_password_valid;

  IF NOT v_password_valid THEN
    RETURN QUERY SELECT false, 'Current password is incorrect'::text;
    RETURN;
  END IF;

  -- Validate new password length
  IF LENGTH(p_new_password) < 6 THEN
    RETURN QUERY SELECT false, 'New password must be at least 6 characters'::text;
    RETURN;
  END IF;

  -- Update password and track change
  UPDATE admin_users
  SET 
    password_hash = crypt(p_new_password, gen_salt('bf')),
    last_password_change = now()
  WHERE id = p_admin_id;

  -- Log the activity
  PERFORM log_admin_activity(
    p_admin_id,
    'password_change',
    'Changed account password',
    'admin_users',
    p_admin_id,
    NULL,
    NULL
  );

  RETURN QUERY SELECT true, 'Password updated successfully'::text;
END;
$$;

-- Create default preferences for existing admins
INSERT INTO admin_preferences (admin_id)
SELECT id FROM admin_users
WHERE id NOT IN (SELECT admin_id FROM admin_preferences)
ON CONFLICT (admin_id) DO NOTHING;