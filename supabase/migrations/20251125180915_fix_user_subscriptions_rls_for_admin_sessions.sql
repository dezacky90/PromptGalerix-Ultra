/*
  # Fix User Subscriptions RLS for Admin Sessions

  1. Changes
    - Drop existing admin policies that check auth.uid() against admin_users
    - Add new policies that check admin session tokens
    - Allow admins with valid session tokens to manage all subscriptions
    
  2. Security
    - Admins can SELECT, INSERT, UPDATE subscriptions for any user
    - Regular users can only SELECT their own subscriptions
    - Admin validation checks admin_sessions table
*/

-- Drop old admin policies
DROP POLICY IF EXISTS "Admins can manage all subscriptions" ON user_subscriptions;
DROP POLICY IF EXISTS "Admins can view all subscriptions" ON user_subscriptions;

-- Create new admin policies using session token validation
CREATE POLICY "Admins can select all subscriptions via session"
  ON user_subscriptions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'authorization'
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can insert subscriptions via session"
  ON user_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'authorization'
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can update subscriptions via session"
  ON user_subscriptions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'authorization'
      AND admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.token = current_setting('request.headers', true)::json->>'authorization'
      AND admin_sessions.expires_at > now()
    )
  );
