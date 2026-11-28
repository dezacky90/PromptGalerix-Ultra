/*
  # Batch 1: Content Lock Fixes, Security Indexes, User Approval System, Auto-Approve

  This migration combines several fixes and features:
  1. Fix content lock trigger functions
  2. Add missing foreign key indexes and optimize RLS policies
  3. Set secure search_path on SECURITY DEFINER functions
  4. Fix prompts RLS policies for admin access and guest visibility
  5. Create user prompt activity tracking (user_prompt_copies table)
  6. Enable real-time replication for content tables
  7. Add user approval system (status, approve_user, reject_user)
  8. Add my_gallery field to user_profiles
  9. Enable auto-approve for new users
*/

-- =============================================
-- 1. FIX CONTENT LOCK TRIGGER (remove is_valid, fix uuid cast)
-- =============================================

CREATE OR REPLACE FUNCTION log_content_lock_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.is_locked IS DISTINCT FROM NEW.is_locked THEN
    IF EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1
    ) THEN
      INSERT INTO admin_activity_logs (
        admin_id,
        action_type,
        action_description,
        affected_table,
        affected_id
      )
      SELECT 
        admin_id,
        'content_lock',
        CASE 
          WHEN NEW.is_locked THEN 'Locked content: ' || NEW.title
          ELSE 'Unlocked content: ' || NEW.title
        END,
        TG_TABLE_NAME,
        NEW.id
      FROM admin_sessions
      WHERE expires_at > now()
      LIMIT 1;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- =============================================
-- 2. ADD MISSING FOREIGN KEY INDEXES
-- =============================================

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_id 
  ON admin_sessions(admin_id);

CREATE INDEX IF NOT EXISTS idx_admin_users_account_created_by 
  ON admin_users(account_created_by);

-- =============================================
-- 3. OPTIMIZE RLS POLICIES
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

-- learning_progress may be named user_learning_progress
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'learning_progress') THEN
    DROP POLICY IF EXISTS "Users can view own progress" ON learning_progress;
    CREATE POLICY "Users can view own progress"
      ON learning_progress
      FOR SELECT
      TO authenticated
      USING (user_id = (select auth.uid()));
    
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
  END IF;
END $$;

-- user_learning_progress policies
DROP POLICY IF EXISTS "Users can view own progress" ON user_learning_progress;
CREATE POLICY "Users can view own progress"
  ON user_learning_progress
  FOR SELECT
  TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can insert own progress" ON user_learning_progress;
CREATE POLICY "Users can insert own progress"
  ON user_learning_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Users can update own progress" ON user_learning_progress;
CREATE POLICY "Users can update own progress"
  ON user_learning_progress
  FOR UPDATE
  TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

-- Event attendances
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

-- User profiles
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
CREATE POLICY "Users can update own profile"
  ON user_profiles
  FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

-- Prompts - everyone can view all prompts (frontend handles lock display)
DROP POLICY IF EXISTS "Users can view unlocked prompts or all if authenticated" ON prompts;
DROP POLICY IF EXISTS "Authenticated users see all prompts, guests see unlocked only" ON prompts;
CREATE POLICY "Everyone can view all prompts"
  ON prompts
  FOR SELECT
  TO public
  USING (true);

-- Prompts UPDATE policy
DROP POLICY IF EXISTS "Allow updates to prompts" ON prompts;
DROP POLICY IF EXISTS "Authenticated users can update prompts" ON prompts;
CREATE POLICY "Authenticated users can update prompts"
  ON prompts
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Learning content
DROP POLICY IF EXISTS "Users can view unlocked or authenticated learning content" ON learning_content;
DROP POLICY IF EXISTS "Public can view learning content" ON learning_content;
DROP POLICY IF EXISTS "Public can update learning content" ON learning_content;
CREATE POLICY "Everyone can view learning content"
  ON learning_content
  FOR SELECT
  TO public
  USING (true);

-- Events - remove duplicate
DROP POLICY IF EXISTS "Allow authenticated to view all events" ON events;

-- =============================================
-- 4. FIX FUNCTION SEARCH PATHS
-- =============================================

ALTER FUNCTION create_user_profile_if_missing(uuid) SET search_path = public;
ALTER FUNCTION can_access_locked_content() SET search_path = public;
ALTER FUNCTION toggle_content_lock(text, uuid, boolean) SET search_path = public;
ALTER FUNCTION log_content_lock_activity() SET search_path = public;
ALTER FUNCTION delete_user_completely(uuid) SET search_path = public;
ALTER FUNCTION create_auth_user_for_admin(uuid, text) SET search_path = public;
ALTER FUNCTION handle_new_user() SET search_path = public;
ALTER FUNCTION notify_users_new_learning() SET search_path = public;
ALTER FUNCTION notify_users_new_series() SET search_path = public;
ALTER FUNCTION notify_users_learning_update() SET search_path = public;
ALTER FUNCTION notify_users_new_prompt() SET search_path = public;
ALTER FUNCTION notify_users_prompt_update() SET search_path = public;
ALTER FUNCTION notify_users_series_update() SET search_path = public;

-- =============================================
-- 5. CREATE USER PROMPT ACTIVITY TRACKING
-- =============================================

CREATE TABLE IF NOT EXISTS user_prompt_copies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt_id uuid REFERENCES prompts(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_prompt_copies_user_id ON user_prompt_copies(user_id);
CREATE INDEX IF NOT EXISTS idx_user_prompt_copies_prompt_id ON user_prompt_copies(prompt_id);
CREATE INDEX IF NOT EXISTS idx_user_prompt_copies_created_at ON user_prompt_copies(created_at DESC);

ALTER TABLE user_prompt_copies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can track their own prompt copies" ON user_prompt_copies;
CREATE POLICY "Users can track their own prompt copies"
  ON user_prompt_copies
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Authenticated users can view copy activity" ON user_prompt_copies;
CREATE POLICY "Authenticated users can view copy activity"
  ON user_prompt_copies
  FOR SELECT
  TO authenticated
  USING (true);

CREATE OR REPLACE FUNCTION get_top_users_by_copies(
  p_limit integer DEFAULT 10
)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  email text,
  avatar_url text,
  total_copies bigint,
  last_copy_at timestamptz
) 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    up.id,
    up.full_name,
    up.email,
    up.avatar_url,
    COUNT(upc.id) as total_copies,
    MAX(upc.created_at) as last_copy_at
  FROM user_profiles up
  INNER JOIN user_prompt_copies upc ON up.id = upc.user_id
  GROUP BY up.id, up.full_name, up.email, up.avatar_url
  HAVING COUNT(upc.id) > 0
  ORDER BY total_copies DESC, last_copy_at DESC
  LIMIT p_limit;
END;
$$;

CREATE OR REPLACE FUNCTION record_prompt_copy(
  p_user_id uuid,
  p_prompt_id uuid
)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO user_prompt_copies (user_id, prompt_id)
  VALUES (p_user_id, p_prompt_id);
END;
$$;

-- =============================================
-- 6. ENABLE REAL-TIME REPLICATION
-- =============================================

ALTER PUBLICATION supabase_realtime ADD TABLE prompts;
ALTER PUBLICATION supabase_realtime ADD TABLE learning_content;

-- =============================================
-- 7. ADD USER APPROVAL SYSTEM
-- =============================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'status'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN status text DEFAULT 'pending';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'approved_at'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN approved_at timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'approved_by'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN approved_by uuid REFERENCES admin_users(id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'rejection_reason'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN rejection_reason text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'rejected_at'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN rejected_at timestamptz;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_profiles_status_check'
  ) THEN
    ALTER TABLE user_profiles 
    ADD CONSTRAINT user_profiles_status_check 
    CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

-- Set all existing users to 'approved' status
UPDATE user_profiles 
SET status = 'approved', approved_at = created_at
WHERE status = 'pending' AND created_at < now() - interval '1 minute';

CREATE OR REPLACE FUNCTION approve_user(
  target_user_id uuid,
  admin_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = admin_id) THEN
    RETURN json_build_object('success', false, 'message', 'Invalid admin ID');
  END IF;

  UPDATE user_profiles
  SET 
    status = 'approved',
    approved_at = now(),
    approved_by = admin_id,
    rejection_reason = NULL,
    rejected_at = NULL
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'User not found');
  END IF;

  RETURN json_build_object('success', true, 'message', 'User approved successfully');
END;
$$;

CREATE OR REPLACE FUNCTION reject_user(
  target_user_id uuid,
  admin_id uuid,
  reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = admin_id) THEN
    RETURN json_build_object('success', false, 'message', 'Invalid admin ID');
  END IF;

  UPDATE user_profiles
  SET 
    status = 'rejected',
    rejected_at = now(),
    approved_by = admin_id,
    rejection_reason = reason,
    approved_at = NULL
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'message', 'User not found');
  END IF;

  RETURN json_build_object('success', true, 'message', 'User rejected successfully');
END;
$$;

CREATE OR REPLACE FUNCTION get_pending_users_count()
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*) FROM user_profiles WHERE status = 'pending';
$$;

CREATE INDEX IF NOT EXISTS idx_user_profiles_status ON user_profiles(status);
CREATE INDEX IF NOT EXISTS idx_user_profiles_approved_at ON user_profiles(approved_at);

-- Update user_profiles RLS
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Admins have full access to user profiles" ON user_profiles;

CREATE POLICY "Users can view own profile"
  ON user_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins have full access to user profiles"
  ON user_profiles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users)
      AND admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users)
      AND admin_sessions.expires_at > now()
    )
  );

-- =============================================
-- 8. ADD my_gallery FIELD
-- =============================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'my_gallery'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN my_gallery text;
  END IF;
END $$;

-- =============================================
-- 9. AUTO-APPROVE NEW USERS
-- =============================================

ALTER TABLE user_profiles ALTER COLUMN status SET DEFAULT 'approved';

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (
    id,
    email,
    full_name,
    status,
    approved_at
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'approved',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, user_profiles.full_name),
    status = 'approved',
    approved_at = COALESCE(user_profiles.approved_at, now());

  RETURN NEW;
END;
$$;
