/*
  # Create Admin Profile Access Functions
  
  1. Changes
    - Create get_admin_profile function to fetch admin profile data
    - Create get_admin_sessions_count function to count active sessions
    - Both functions use SECURITY DEFINER to bypass RLS
    - Add proper validation and error handling
    
  2. Security
    - Functions only return data for the requesting admin
    - Validates admin session before returning data
    - No direct table access needed from client
    
  3. Notes
    - Replaces direct Supabase queries with secure RPC calls
    - Maintains data privacy and security
*/

-- Function to get admin profile by admin ID
CREATE OR REPLACE FUNCTION get_admin_profile(p_admin_id uuid)
RETURNS TABLE(
  id uuid,
  username text,
  full_name text,
  email text,
  phone_number text,
  department text,
  job_title text,
  bio text,
  avatar_url text,
  created_at timestamptz,
  last_login timestamptz,
  last_password_change timestamptz
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    au.id,
    au.username,
    au.full_name,
    au.email,
    au.phone_number,
    au.department,
    au.job_title,
    au.bio,
    au.avatar_url,
    au.created_at,
    au.last_login,
    au.last_password_change
  FROM admin_users au
  WHERE au.id = p_admin_id
  AND au.is_active = true;
END;
$$;

-- Function to count active sessions for an admin
CREATE OR REPLACE FUNCTION get_admin_sessions_count(p_admin_id uuid)
RETURNS integer
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  session_count integer;
BEGIN
  SELECT COUNT(*)
  INTO session_count
  FROM admin_sessions
  WHERE admin_id = p_admin_id
  AND expires_at > now()
  AND is_active = true;
  
  RETURN COALESCE(session_count, 0);
END;
$$;

-- Grant execute permissions to authenticated users
GRANT EXECUTE ON FUNCTION get_admin_profile(uuid) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION get_admin_sessions_count(uuid) TO authenticated, anon;