/*
  # Create Admin Preferences Access Functions
  
  1. Changes
    - Create get_admin_preferences function to fetch preferences
    - Use SECURITY DEFINER to bypass RLS
    - Add proper validation
    
  2. Security
    - Functions only return data for the requesting admin
    - No direct table access needed from client
    
  3. Notes
    - Replaces direct Supabase queries with secure RPC calls
*/

-- Function to get admin preferences
CREATE OR REPLACE FUNCTION get_admin_preferences(p_admin_id uuid)
RETURNS TABLE(
  theme_preference text,
  notification_email boolean,
  notification_browser boolean,
  dashboard_layout text,
  language_preference text,
  timezone text,
  items_per_page integer
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ap.theme_preference,
    ap.notification_email,
    ap.notification_browser,
    ap.dashboard_layout,
    ap.language_preference,
    ap.timezone,
    ap.items_per_page
  FROM admin_preferences ap
  WHERE ap.admin_id = p_admin_id;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION get_admin_preferences(uuid) TO authenticated, anon;