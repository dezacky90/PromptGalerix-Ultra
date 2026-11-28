/*
  # Fix Admin Authentication - pgcrypto Search Path

  1. Problem
    - The `crypt` function from pgcrypto extension cannot be found
    - Extension is installed in `extensions` schema but functions use `search_path = public`
  
  2. Solution
    - Update all admin RPC functions to include `extensions` in search_path
    - This allows access to pgcrypto functions (crypt, gen_salt, gen_random_bytes)
  
  3. Changes
    - Update `verify_admin_password` function search_path
    - Update `create_admin_session` function search_path
    - Update `verify_admin_session` function search_path
    - Update `cleanup_expired_sessions` function search_path
    - Update `logout_admin_session` function search_path
*/

-- Function: Verify admin password
CREATE OR REPLACE FUNCTION verify_admin_password(
  p_username text,
  p_password text
)
RETURNS TABLE(admin_id uuid, username text) 
SECURITY DEFINER
SET search_path = public, extensions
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
SET search_path = public, extensions
LANGUAGE plpgsql
AS $$
DECLARE
  v_token text;
  v_expires_at timestamptz;
BEGIN
  v_token := encode(gen_random_bytes(32), 'hex');
  v_expires_at := now() + interval '24 hours';
  
  INSERT INTO admin_sessions (admin_id, token, expires_at, ip_address)
  VALUES (p_admin_id, v_token, v_expires_at, p_ip_address);
  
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
SET search_path = public, extensions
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
SET search_path = public, extensions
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
SET search_path = public, extensions
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM admin_sessions WHERE token = p_token;
  RETURN FOUND;
END;
$$;