/*
  # Admin Password Reset System

  ## Purpose
  Allow admins to reset user passwords from the admin panel with complete audit trail.

  ## Changes
  1. New Tables
    - `password_reset_logs` - Track all password reset activities
      - `id` (uuid, primary key)
      - `user_id` (uuid, references user_profiles)
      - `admin_id` (uuid, references admin_users)
      - `reset_at` (timestamptz)
      - `temp_password_used` (boolean)
      - `new_password_set` (boolean)

  2. Schema Changes
    - Add `password_reset_required` column to user_profiles
    - Add `password_reset_at` column to user_profiles

  3. Functions
    - `admin_reset_user_password()` - Reset user password with admin verification
    - Returns success message with user details

  4. Security
    - Admin token verification required
    - Only admins can reset passwords
    - Complete audit logging
    - RLS policies for password_reset_logs table
*/

-- Add password reset tracking columns to user_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'password_reset_required'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN password_reset_required boolean DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'password_reset_at'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN password_reset_at timestamptz;
  END IF;
END $$;

-- Create password_reset_logs table
CREATE TABLE IF NOT EXISTS password_reset_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES user_profiles(id) ON DELETE CASCADE NOT NULL,
  admin_id uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  reset_at timestamptz DEFAULT now() NOT NULL,
  temp_password_used boolean DEFAULT false,
  new_password_set boolean DEFAULT false,
  reset_reason text,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Enable RLS on password_reset_logs
ALTER TABLE password_reset_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Admins can view all password reset logs
CREATE POLICY "Admins can view all password reset logs"
  ON password_reset_logs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = (
        SELECT admin_id FROM admin_sessions
        WHERE token = current_setting('request.headers', true)::json->>'authorization'
        AND expires_at > now()
        LIMIT 1
      )
    )
  );

-- Policy: System can insert password reset logs
CREATE POLICY "System can insert password reset logs"
  ON password_reset_logs FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_password_reset_logs_user_id ON password_reset_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_logs_admin_id ON password_reset_logs(admin_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_logs_reset_at ON password_reset_logs(reset_at DESC);

-- Function to reset user password (admin only)
CREATE OR REPLACE FUNCTION admin_reset_user_password(
  p_admin_token text,
  p_user_id uuid,
  p_new_password text DEFAULT 'user123*'
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin_id uuid;
  v_user_email text;
  v_user_name text;
  v_auth_user_id uuid;
BEGIN
  -- Verify admin session token
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_admin_token
    AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid or expired admin session'
    );
  END IF;

  -- Get user details
  SELECT email, full_name, id INTO v_user_email, v_user_name, v_auth_user_id
  FROM user_profiles
  WHERE id = p_user_id;

  IF v_user_email IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  -- Update password in auth.users table
  UPDATE auth.users
  SET
    encrypted_password = crypt(p_new_password, gen_salt('bf')),
    updated_at = now()
  WHERE id = v_auth_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Failed to update password in auth system'
    );
  END IF;

  -- Mark user as requiring password reset
  UPDATE user_profiles
  SET
    password_reset_required = true,
    password_reset_at = now(),
    updated_at = now()
  WHERE id = p_user_id;

  -- Log the password reset
  INSERT INTO password_reset_logs (user_id, admin_id, reset_reason)
  VALUES (p_user_id, v_admin_id, 'Admin reset from user management panel');

  -- Return success with user details
  RETURN json_build_object(
    'success', true,
    'message', 'Password reset successfully',
    'user_email', v_user_email,
    'user_name', v_user_name,
    'temp_password', p_new_password
  );
END;
$$;