/*
  # Security Fix Part 3: Remove Duplicate and Overlapping RLS Policies

  ## Problem
  Multiple tables have duplicate permissive policies for the same role and action,
  which creates confusion and potential security issues.

  ## Tables with Duplicate Policies
  1. prompts - Multiple UPDATE policies
  2. learning_content - Multiple UPDATE policies
  3. events - Multiple UPDATE policies
  4. user_profiles - Multiple overlapping policies
  5. site_settings - Multiple SELECT policies
  6. content_edit_sessions - Multiple SELECT policies

  ## Solution
  Keep only one consolidated policy per (table, action, role) combination.
  Remove redundant policies and consolidate logic where needed.

  ## Security Impact
  - Clearer security model
  - Easier to audit and maintain
  - Prevents policy conflicts
*/

-- 1. Fix prompts UPDATE policies (keep only the new optimized one)
DROP POLICY IF EXISTS "Authenticated admins can update prompts" ON prompts;
-- Keep "Users and admins can update prompts" which was just recreated

-- 2. Fix learning_content UPDATE policies
DROP POLICY IF EXISTS "Admins have full update access to learning content" ON learning_content;
DROP POLICY IF EXISTS "Allow updates to learning content" ON learning_content;
-- Keep "Authenticated admins can update learning content"

-- 3. Fix events UPDATE policies
DROP POLICY IF EXISTS "Allow authenticated to update events" ON events;
-- Keep "Admins have full update access to events"

-- 4. Fix user_profiles policies (most complex - has many duplicates)
-- For SELECT: Drop all duplicates
DROP POLICY IF EXISTS "Admins have full access to user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Users can view all profiles" ON user_profiles;
-- Keep: "Admins can view all user profiles" and "Users can view own profile"

-- Create public read policy for approved users
DROP POLICY IF EXISTS "Public can view approved profiles" ON user_profiles;
CREATE POLICY "Public can view approved profiles"
ON user_profiles FOR SELECT
TO public
USING (status = 'approved');

-- For INSERT: Drop duplicate
DROP POLICY IF EXISTS "Admins have full access to user profiles" ON user_profiles;
-- Keep: "Allow profile creation during signup"

-- For UPDATE: Drop duplicates
DROP POLICY IF EXISTS "Admins have full access to user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins have full update access to user profiles" ON user_profiles;
-- Keep: "Users can update own profile"

-- Add back admin update policy
DROP POLICY IF EXISTS "Admins can update all profiles" ON user_profiles;
CREATE POLICY "Admins can update all profiles"
ON user_profiles FOR UPDATE
TO authenticated
USING (is_current_user_admin())
WITH CHECK (is_current_user_admin());

-- 5. Fix site_settings SELECT policies
DROP POLICY IF EXISTS "Admins can manage settings" ON site_settings;
-- Keep "Anyone can view settings"

-- Recreate admin update policy for site_settings
DROP POLICY IF EXISTS "Admins can update settings" ON site_settings;
CREATE POLICY "Admins can update settings"
ON site_settings FOR UPDATE
TO authenticated
USING (is_current_user_admin())
WITH CHECK (is_current_user_admin());

-- 6. content_edit_sessions already fixed in part 2 (merged into one policy)