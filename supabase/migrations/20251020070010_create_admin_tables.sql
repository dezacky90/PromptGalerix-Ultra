/*
  # Create Admin System Tables

  1. New Tables
    - `admin_users`
      - `id` (uuid, primary key) - Unique identifier for admin
      - `username` (text, unique) - Admin username for login
      - `password_hash` (text) - Bcrypt hashed password
      - `created_at` (timestamptz) - Account creation timestamp
      - `last_login` (timestamptz) - Last successful login time
    
    - `admin_sessions`
      - `id` (uuid, primary key) - Session identifier
      - `admin_id` (uuid, foreign key) - Reference to admin_users
      - `token` (text, unique) - Session token for authentication
      - `created_at` (timestamptz) - Session creation time
      - `expires_at` (timestamptz) - Session expiration time
      - `ip_address` (text) - IP address of login (optional)

  2. Security
    - Enable RLS on both tables
    - Only authenticated admins can read their own data
    - No public access to admin tables
    - Sessions auto-expire after 24 hours

  3. Functions
    - `verify_admin_password` - Check username/password and return admin_id
    - `create_admin_session` - Create new session token
    - `verify_admin_session` - Validate session token
    - `cleanup_expired_sessions` - Remove expired sessions

  4. Initial Data
    - Create default admin account
    - Username: admin
    - Password: admin123 (MUST be changed in production)
*/

-- Create admin_users table
CREATE TABLE IF NOT EXISTS admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz DEFAULT now(),
  last_login timestamptz
);

-- Create admin_sessions table
CREATE TABLE IF NOT EXISTS admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz NOT NULL,
  ip_address text
);

-- Enable RLS
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies: No direct access, only through functions
CREATE POLICY "No direct access to admin_users"
  ON admin_users
  FOR ALL
  TO anon, authenticated
  USING (false);

CREATE POLICY "No direct access to admin_sessions"
  ON admin_sessions
  FOR ALL
  TO anon, authenticated
  USING (false);

-- Function: Verify admin password
CREATE OR REPLACE FUNCTION verify_admin_password(
  p_username text,
  p_password text
)
RETURNS TABLE(admin_id uuid, username text) 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT au.id, au.username
  FROM admin_users au
  WHERE au.username = p_username
    AND au.password_hash = crypt(p_password, au.password_hash);
END;
$$;

-- Function: Create admin session
CREATE OR REPLACE FUNCTION create_admin_session(
  p_admin_id uuid,
  p_ip_address text DEFAULT NULL
)
RETURNS TABLE(session_token text, expires_at timestamptz)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_token text;
  v_expires_at timestamptz;
BEGIN
  -- Generate random token
  v_token := encode(gen_random_bytes(32), 'hex');
  v_expires_at := now() + interval '24 hours';
  
  -- Insert session
  INSERT INTO admin_sessions (admin_id, token, expires_at, ip_address)
  VALUES (p_admin_id, v_token, v_expires_at, p_ip_address);
  
  -- Update last login
  UPDATE admin_users
  SET last_login = now()
  WHERE id = p_admin_id;
  
  RETURN QUERY SELECT v_token, v_expires_at;
END;
$$;

-- Function: Verify admin session
CREATE OR REPLACE FUNCTION verify_admin_session(p_token text)
RETURNS TABLE(admin_id uuid, username text, is_valid boolean)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    au.id,
    au.username,
    (s.expires_at > now()) as is_valid
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_token;
END;
$$;

-- Function: Cleanup expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS integer
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  deleted_count integer;
BEGIN
  DELETE FROM admin_sessions
  WHERE expires_at < now();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- Function: Logout (delete session)
CREATE OR REPLACE FUNCTION logout_admin_session(p_token text)
RETURNS boolean
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM admin_sessions WHERE token = p_token;
  RETURN FOUND;
END;
$$;

-- Enable pgcrypto extension for password hashing
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Insert default admin (password: admin123)
INSERT INTO admin_users (username, password_hash)
VALUES ('admin', crypt('admin123', gen_salt('bf')))
ON CONFLICT (username) DO NOTHING;

-- Create index for faster session lookups
CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON admin_sessions(token);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);