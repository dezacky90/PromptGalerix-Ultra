/*
  # Fix Security Issues - Part 1: Indexes and RLS Policies
  
  ## Summary
  Fix performance and security issues:
  1. Add missing foreign key indexes
  2. Optimize RLS policies with (select auth.uid())
  3. Remove duplicate permissive policies
  
  ## Changes
  
  ### Foreign Key Indexes
  - admin_sessions.admin_id
  - admin_users.account_created_by
  - learning_progress.content_id
  
  ### RLS Policy Optimization
  Replace auth.uid() with (select auth.uid()) to prevent per-row re-evaluation
  
  ### Duplicate Policy Removal
  Remove conflicting duplicate policies that cause ambiguity
*/

-- =============================================
-- 1. ADD MISSING FOREIGN KEY INDEXES
-- =============================================

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_id 
  ON admin_sessions(admin_id);

CREATE INDEX IF NOT EXISTS idx_admin_users_account_created_by 
  ON admin_users(account_created_by);

CREATE INDEX IF NOT EXISTS idx_learning_progress_content_id 
  ON learning_progress(content_id);

-- =============================================
-- 2. OPTIMIZE RLS POLICIES - NOTIFICATIONS
-- =============================================

DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
CREATE POLICY "Users can view own notifications"
  ON notifications
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can update own notifications" ON notifications;
CREATE POLICY "Users can update own notifications"
  ON notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- =============================================
-- 3. OPTIMIZE RLS POLICIES - LEARNING PROGRESS
-- =============================================

DROP POLICY IF EXISTS "Users can view own progress" ON learning_progress;
CREATE POLICY "Users can view own progress"
  ON learning_progress
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

-- Remove duplicate policy
DROP POLICY IF EXISTS "Users can manage own progress" ON learning_progress;

DROP POLICY IF EXISTS "Users can insert own progress" ON learning_progress;
CREATE POLICY "Users can insert own progress"
  ON learning_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can update own progress" ON learning_progress;
CREATE POLICY "Users can update own progress"
  ON learning_progress
  FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- =============================================
-- 4. OPTIMIZE RLS POLICIES - USER ANALYTICS
-- =============================================

DROP POLICY IF EXISTS "Users can insert own analytics" ON user_analytics;
CREATE POLICY "Users can insert own analytics"
  ON user_analytics
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

-- =============================================
-- 5. OPTIMIZE RLS POLICIES - EVENT ATTENDANCES
-- =============================================

DROP POLICY IF EXISTS "Users can mark their own attendance" ON event_attendances;
CREATE POLICY "Users can mark their own attendance"
  ON event_attendances
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can update their own attendance" ON event_attendances;
CREATE POLICY "Users can update their own attendance"
  ON event_attendances
  FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own attendance" ON event_attendances;
CREATE POLICY "Users can delete their own attendance"
  ON event_attendances
  FOR DELETE
  TO authenticated
  USING (user_id = (select auth.uid()));

-- =============================================
-- 6. OPTIMIZE RLS POLICIES - USER PROFILES
-- =============================================

DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
CREATE POLICY "Users can update own profile"
  ON user_profiles
  FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

-- =============================================
-- 7. OPTIMIZE RLS POLICIES - PROMPTS
-- =============================================

DROP POLICY IF EXISTS "Users can view unlocked prompts or all if authenticated" ON prompts;
CREATE POLICY "Users can view unlocked prompts or all if authenticated"
  ON prompts
  FOR SELECT
  TO anon, authenticated
  USING (
    is_locked = false
    OR
    ((select auth.uid()) IS NOT NULL)
  );

-- =============================================
-- 8. OPTIMIZE RLS POLICIES - LEARNING CONTENT
-- =============================================

DROP POLICY IF EXISTS "Users can view unlocked or authenticated learning content" ON learning_content;
CREATE POLICY "Users can view unlocked or authenticated learning content"
  ON learning_content
  FOR SELECT
  TO anon, authenticated
  USING (
    (is_locked = false)
    OR
    ((select auth.uid()) IS NOT NULL)
  );

-- =============================================
-- 9. REMOVE DUPLICATE POLICIES
-- =============================================

-- Events table - remove duplicate SELECT policy
DROP POLICY IF EXISTS "Allow authenticated to view all events" ON events;

-- Learning content - remove duplicate policies
DROP POLICY IF EXISTS "Public can view learning content" ON learning_content;
DROP POLICY IF EXISTS "Public can update learning content" ON learning_content;
