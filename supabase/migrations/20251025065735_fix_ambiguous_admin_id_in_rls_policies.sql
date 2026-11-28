/*
  # Fix Ambiguous admin_id Column Reference in RLS Policies

  ## Overview
  Resolve the "column reference 'admin_id' is ambiguous" error by explicitly qualifying
  all admin_id column references in RLS policies. When RLS policies use subqueries,
  PostgreSQL needs clear table qualification to determine which table's admin_id to use.

  ## Changes
  1. Drop existing ambiguous RLS policies on admin_activity_logs
  2. Drop existing ambiguous RLS policies on admin_preferences
  3. Recreate policies with fully qualified admin_id references
  4. Use explicit table aliases throughout to prevent ambiguity

  ## Security
  - Maintains identical security logic
  - Only changes column qualification, not access rules
  - Policies still restrict access to authenticated admins with valid sessions
  - No changes to data access patterns

  ## Notes
  - The ambiguity occurs because both admin_activity_logs and admin_preferences have admin_id columns
  - The subquery context makes it unclear whether admin_id refers to the outer table or joined tables
  - Explicit qualification (e.g., aal.admin_id) resolves this completely
*/

-- Drop existing ambiguous RLS policies on admin_activity_logs
DROP POLICY IF EXISTS "Admins can view own activity logs" ON admin_activity_logs;

-- Drop existing ambiguous RLS policies on admin_preferences
DROP POLICY IF EXISTS "Admins can view own preferences" ON admin_preferences;
DROP POLICY IF EXISTS "Admins can update own preferences" ON admin_preferences;

-- Recreate RLS policy for admin_activity_logs with explicit qualification
CREATE POLICY "Admins can view own activity logs"
  ON admin_activity_logs
  FOR SELECT
  TO authenticated
  USING (
    admin_activity_logs.admin_id IN (
      SELECT au.id FROM admin_users au
      JOIN admin_sessions s ON s.admin_id = au.id
      WHERE s.token = current_setting('request.headers', true)::json->>'authorization'
      AND s.expires_at > now()
    )
  );

-- Recreate RLS policy for admin_preferences SELECT with explicit qualification
CREATE POLICY "Admins can view own preferences"
  ON admin_preferences
  FOR SELECT
  TO authenticated
  USING (
    admin_preferences.admin_id IN (
      SELECT au.id FROM admin_users au
      JOIN admin_sessions s ON s.admin_id = au.id
      WHERE s.token = current_setting('request.headers', true)::json->>'authorization'
      AND s.expires_at > now()
    )
  );

-- Recreate RLS policy for admin_preferences UPDATE with explicit qualification
CREATE POLICY "Admins can update own preferences"
  ON admin_preferences
  FOR UPDATE
  TO authenticated
  USING (
    admin_preferences.admin_id IN (
      SELECT au.id FROM admin_users au
      JOIN admin_sessions s ON s.admin_id = au.id
      WHERE s.token = current_setting('request.headers', true)::json->>'authorization'
      AND s.expires_at > now()
    )
  );

-- Add comments to document the fix
COMMENT ON POLICY "Admins can view own activity logs" ON admin_activity_logs IS 
  'RLS policy with explicit admin_id qualification to avoid ambiguity in subqueries';

COMMENT ON POLICY "Admins can view own preferences" ON admin_preferences IS 
  'RLS policy with explicit admin_id qualification to avoid ambiguity in subqueries';

COMMENT ON POLICY "Admins can update own preferences" ON admin_preferences IS 
  'RLS policy with explicit admin_id qualification to avoid ambiguity in subqueries';
