/*
  # Security Fix Part 2: Optimize RLS Auth Function Calls

  ## Problem
  Multiple RLS policies call auth functions directly (e.g., auth.uid()) which causes
  the function to be re-evaluated for each row, leading to poor performance at scale.

  ## Solution
  Wrap auth function calls with SELECT to evaluate once per query:
  - auth.uid() → (SELECT auth.uid())

  ## Tables Affected
  1. prompts - "Users and admins can update prompts"
  2. user_profiles - Multiple policies
  3. admin_activity_logs - "Admins can view own activity logs"
  4. admin_preferences - Multiple policies
  5. user_prompt_copies - "Users can track their own prompt copies"
  6. content_lock_history - "Admins can view lock history"
  7. content_edit_history - "Admins can view edit history"
  8. content_edit_sessions - Multiple policies

  ## Performance Impact
  - Reduces CPU usage by evaluating auth functions once per query instead of per row
  - Significantly improves query performance on large tables
*/

-- Fix prompts policies
DROP POLICY IF EXISTS "Users and admins can update prompts" ON prompts;

CREATE POLICY "Users and admins can update prompts"
ON prompts FOR UPDATE
TO public
USING (
  NOT is_locked OR 
  (SELECT auth.uid()) IN (
    SELECT id FROM admin_users WHERE is_active = true
  )
);

-- Fix user_profiles policies
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Admins can view all user profiles" ON user_profiles;

CREATE POLICY "Users can view own profile"
ON user_profiles FOR SELECT
TO authenticated
USING (id = (SELECT auth.uid()));

CREATE POLICY "Users can update own profile"
ON user_profiles FOR UPDATE
TO authenticated
USING (id = (SELECT auth.uid()))
WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "Admins can view all user profiles"
ON user_profiles FOR SELECT
TO authenticated
USING (is_current_user_admin());

-- Fix admin_activity_logs policy
DROP POLICY IF EXISTS "Admins can view own activity logs" ON admin_activity_logs;

CREATE POLICY "Admins can view own activity logs"
ON admin_activity_logs FOR SELECT
TO authenticated
USING (admin_id = (SELECT auth.uid()));

-- Fix admin_preferences policies
DROP POLICY IF EXISTS "Admins can view own preferences" ON admin_preferences;
DROP POLICY IF EXISTS "Admins can update own preferences" ON admin_preferences;

CREATE POLICY "Admins can view own preferences"
ON admin_preferences FOR SELECT
TO authenticated
USING (admin_id = (SELECT auth.uid()));

CREATE POLICY "Admins can update own preferences"
ON admin_preferences FOR UPDATE
TO authenticated
USING (admin_id = (SELECT auth.uid()))
WITH CHECK (admin_id = (SELECT auth.uid()));

-- Fix user_prompt_copies policy
DROP POLICY IF EXISTS "Users can track their own prompt copies" ON user_prompt_copies;

CREATE POLICY "Users can track their own prompt copies"
ON user_prompt_copies FOR ALL
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

-- Fix content_lock_history policy
DROP POLICY IF EXISTS "Admins can view lock history" ON content_lock_history;

CREATE POLICY "Admins can view lock history"
ON content_lock_history FOR SELECT
TO authenticated
USING (is_current_user_admin());

-- Fix content_edit_history policy
DROP POLICY IF EXISTS "Admins can view edit history" ON content_edit_history;

CREATE POLICY "Admins can view edit history"
ON content_edit_history FOR SELECT
TO authenticated
USING (is_current_user_admin());

-- Fix content_edit_sessions policies
DROP POLICY IF EXISTS "Admins can manage own sessions" ON content_edit_sessions;
DROP POLICY IF EXISTS "Admins can view edit sessions" ON content_edit_sessions;

CREATE POLICY "Admins can manage edit sessions"
ON content_edit_sessions FOR ALL
TO authenticated
USING (is_current_user_admin())
WITH CHECK (is_current_user_admin());