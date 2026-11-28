/*
  # Batch 2: Content Lock Metadata, Edit History, Security Fixes, Admin Functions

  Creates lock metadata, edit history tracking, fixes RLS policies, and admin functions.
*/

-- =============================================
-- 1. ADD LOCK METADATA COLUMNS
-- =============================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'locked_at') THEN
    ALTER TABLE prompts ADD COLUMN locked_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'locked_by') THEN
    ALTER TABLE prompts ADD COLUMN locked_by uuid REFERENCES admin_users(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'lock_reason') THEN
    ALTER TABLE prompts ADD COLUMN lock_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'learning_content' AND column_name = 'locked_at') THEN
    ALTER TABLE learning_content ADD COLUMN locked_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'learning_content' AND column_name = 'locked_by') THEN
    ALTER TABLE learning_content ADD COLUMN locked_by uuid REFERENCES admin_users(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'learning_content' AND column_name = 'lock_reason') THEN
    ALTER TABLE learning_content ADD COLUMN lock_reason text;
  END IF;
END $$;

-- =============================================
-- 2. CREATE HELPER FUNCTIONS FIRST
-- =============================================

CREATE OR REPLACE FUNCTION check_admin_session_from_headers()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM admin_sessions WHERE expires_at > now() LIMIT 1
  );
END;
$$;

-- Fix is_current_user_admin to check by email pattern
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_email text;
  admin_id_from_email text;
  admin_exists boolean;
BEGIN
  SELECT email INTO current_email FROM auth.users WHERE id = auth.uid();
  IF current_email IS NULL THEN RETURN false; END IF;
  IF current_email LIKE 'admin-%@system.local' THEN
    admin_id_from_email := SUBSTRING(current_email FROM 7 FOR 36);
    SELECT EXISTS (
      SELECT 1 FROM admin_users WHERE id::text = admin_id_from_email AND is_active = true
    ) INTO admin_exists;
    RETURN COALESCE(admin_exists, false);
  END IF;
  RETURN false;
END;
$$;

-- Fix verify_admin_password
CREATE OR REPLACE FUNCTION public.verify_admin_password(
  p_username text, p_password text
)
RETURNS TABLE(admin_id uuid, username text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT au.id as admin_id, au.username
  FROM admin_users au
  WHERE au.username = p_username
    AND au.password_hash = crypt(p_password, au.password_hash)
    AND au.is_active = true;
END;
$$;

-- =============================================
-- 3. CREATE CONTENT LOCK HISTORY
-- =============================================

CREATE TABLE IF NOT EXISTS content_lock_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('prompt', 'learning_content')),
  content_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('locked', 'unlocked')),
  admin_id uuid REFERENCES admin_users(id),
  reason text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE content_lock_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view lock history" ON content_lock_history;
CREATE POLICY "Admins can view lock history"
  ON content_lock_history FOR SELECT TO authenticated
  USING (is_current_user_admin());

DROP POLICY IF EXISTS "System can insert lock history" ON content_lock_history;
CREATE POLICY "System can insert lock history"
  ON content_lock_history FOR INSERT TO authenticated
  WITH CHECK (true);

-- =============================================
-- 4. CREATE CONTENT EDIT HISTORY
-- =============================================

CREATE TABLE IF NOT EXISTS content_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('prompt', 'learning_content', 'event')),
  content_id uuid NOT NULL,
  admin_id uuid REFERENCES admin_users(id),
  action text NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
  changes jsonb,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE content_edit_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view edit history" ON content_edit_history;
CREATE POLICY "Admins can view edit history"
  ON content_edit_history FOR SELECT TO authenticated
  USING (is_current_user_admin());

DROP POLICY IF EXISTS "System can insert edit history" ON content_edit_history;
CREATE POLICY "System can insert edit history"
  ON content_edit_history FOR INSERT TO authenticated
  WITH CHECK (true);

-- =============================================
-- 5. CREATE CONTENT EDIT SESSIONS
-- =============================================

CREATE TABLE IF NOT EXISTS content_edit_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type text NOT NULL CHECK (content_type IN ('prompt', 'learning_content', 'event')),
  content_id uuid NOT NULL,
  admin_id uuid REFERENCES admin_users(id) NOT NULL,
  started_at timestamptz DEFAULT now(),
  last_activity timestamptz DEFAULT now(),
  is_active boolean DEFAULT true,
  UNIQUE(content_type, content_id, admin_id)
);
ALTER TABLE content_edit_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage edit sessions" ON content_edit_sessions;
CREATE POLICY "Admins can manage edit sessions"
  ON content_edit_sessions FOR ALL TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());

-- =============================================
-- 6. FIX RLS POLICIES
-- =============================================

-- Prompts UPDATE
DROP POLICY IF EXISTS "Users and admins can update prompts" ON prompts;
DROP POLICY IF EXISTS "Authenticated admins can update prompts" ON prompts;
DROP POLICY IF EXISTS "Allow updates to unlocked prompts or by admins" ON prompts;
CREATE POLICY "Allow updates to unlocked prompts or by admins"
  ON prompts FOR UPDATE TO public
  USING (NOT is_locked OR check_admin_session_from_headers())
  WITH CHECK (true);

-- Learning content UPDATE
DROP POLICY IF EXISTS "Authenticated admins can update learning content" ON learning_content;
DROP POLICY IF EXISTS "Admins have full update access to learning content" ON learning_content;
DROP POLICY IF EXISTS "Allow updates to learning content" ON learning_content;
DROP POLICY IF EXISTS "Allow updates to learning content by admins" ON learning_content;
CREATE POLICY "Allow updates to learning content by admins"
  ON learning_content FOR UPDATE TO public
  USING (check_admin_session_from_headers())
  WITH CHECK (check_admin_session_from_headers());

-- User profiles
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Admins have full access to user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins can view all user profiles" ON user_profiles;
DROP POLICY IF EXISTS "Admins can update all profiles" ON user_profiles;
DROP POLICY IF EXISTS "Public can view approved profiles" ON user_profiles;

CREATE POLICY "Users can view own profile"
  ON user_profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));
CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Admins can view all user profiles"
  ON user_profiles FOR SELECT TO authenticated
  USING (is_current_user_admin());
CREATE POLICY "Admins can update all profiles"
  ON user_profiles FOR UPDATE TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());
CREATE POLICY "Public can view approved profiles"
  ON user_profiles FOR SELECT TO public
  USING (status = 'approved');

-- Admin preferences
DROP POLICY IF EXISTS "Admins can view own preferences" ON admin_preferences;
DROP POLICY IF EXISTS "Admins can update own preferences" ON admin_preferences;
CREATE POLICY "Admins can view own preferences"
  ON admin_preferences FOR SELECT TO authenticated
  USING (admin_id = (SELECT auth.uid()));
CREATE POLICY "Admins can update own preferences"
  ON admin_preferences FOR UPDATE TO authenticated
  USING (admin_id = (SELECT auth.uid()))
  WITH CHECK (admin_id = (SELECT auth.uid()));

-- Site settings admin update
DROP POLICY IF EXISTS "Admins can update settings" ON site_settings;
CREATE POLICY "Admins can update settings"
  ON site_settings FOR UPDATE TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());

-- =============================================
-- 7. ADMIN FUNCTIONS
-- =============================================

CREATE OR REPLACE FUNCTION admin_update_prompt(
  p_session_token text, p_prompt_id uuid, p_updates jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_updated_prompt jsonb;
BEGIN
  SELECT au.id INTO v_admin_id
  FROM admin_sessions s
  JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token
    AND s.expires_at > now() AND au.is_active = true;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Invalid or expired admin session';
  END IF;

  UPDATE prompts SET
    title = COALESCE((p_updates->>'title')::text, title),
    content = COALESCE((p_updates->>'content')::text, content),
    category = COALESCE((p_updates->>'category')::text, category),
    image_url = COALESCE((p_updates->>'image_url')::text, image_url),
    is_locked = COALESCE((p_updates->>'is_locked')::boolean, is_locked),
    lock_reason = CASE WHEN p_updates ? 'lock_reason' THEN (p_updates->>'lock_reason')::text ELSE lock_reason END,
    locked_at = CASE WHEN (p_updates->>'is_locked')::boolean = true THEN now() WHEN (p_updates->>'is_locked')::boolean = false THEN NULL ELSE locked_at END,
    locked_by = CASE WHEN (p_updates->>'is_locked')::boolean = true THEN v_admin_id WHEN (p_updates->>'is_locked')::boolean = false THEN NULL ELSE locked_by END
  WHERE id = p_prompt_id
  RETURNING jsonb_build_object('id', id, 'title', title, 'content', content, 'category', category, 'image_url', image_url, 'is_locked', is_locked, 'lock_reason', lock_reason, 'locked_at', locked_at, 'locked_by', locked_by, 'created_at', created_at::text, 'copy_count', copy_count) INTO v_updated_prompt;

  IF v_updated_prompt IS NULL THEN RAISE EXCEPTION 'Prompt not found'; END IF;
  RETURN v_updated_prompt;
END;
$$;

CREATE OR REPLACE FUNCTION admin_delete_prompt(
  p_session_token text, p_prompt_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id
  FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid or expired admin session'; END IF;
  DELETE FROM prompts WHERE id = p_prompt_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Prompt not found'; END IF;
  RETURN jsonb_build_object('success', true, 'message', 'Prompt deleted successfully');
END;
$$;

-- =============================================
-- 8. FIX TRIGGERS
-- =============================================

CREATE OR REPLACE FUNCTION log_content_lock_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.is_locked IS DISTINCT FROM NEW.is_locked) THEN
    INSERT INTO content_lock_history (content_type, content_id, action, admin_id, reason)
    VALUES (
      CASE TG_TABLE_NAME WHEN 'prompts' THEN 'prompt' WHEN 'learning_content' THEN 'learning_content' ELSE TG_TABLE_NAME END,
      NEW.id, CASE WHEN NEW.is_locked THEN 'locked' ELSE 'unlocked' END, NEW.locked_by, NEW.lock_reason
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prompts_lock_activity ON prompts;
CREATE TRIGGER prompts_lock_activity BEFORE UPDATE ON prompts FOR EACH ROW EXECUTE FUNCTION log_content_lock_activity();

DROP TRIGGER IF EXISTS learning_content_lock_activity ON learning_content;
CREATE TRIGGER learning_content_lock_activity BEFORE UPDATE ON learning_content FOR EACH ROW EXECUTE FUNCTION log_content_lock_activity();

CREATE OR REPLACE FUNCTION log_content_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_action text; v_changes jsonb; v_content_type text; v_admin_id uuid;
BEGIN
  v_content_type := TG_TABLE_NAME;
  IF v_content_type = 'prompts' THEN v_content_type := 'prompt'; END IF;
  v_admin_id := auth.uid();
  IF v_admin_id IS NULL AND TG_TABLE_NAME = 'prompts' THEN v_admin_id := NEW.locked_by; END IF;
  IF (TG_OP = 'INSERT') THEN v_action := 'created'; v_changes := to_jsonb(NEW);
  ELSIF (TG_OP = 'UPDATE') THEN v_action := 'updated'; v_changes := jsonb_build_object('old', to_jsonb(OLD), 'new', to_jsonb(NEW));
  ELSIF (TG_OP = 'DELETE') THEN v_action := 'deleted'; v_changes := to_jsonb(OLD); END IF;
  IF v_admin_id IS NOT NULL THEN
    INSERT INTO content_edit_history (content_type, content_id, admin_id, action, changes)
    VALUES (v_content_type, COALESCE(NEW.id, OLD.id), v_admin_id, v_action, v_changes);
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS prompts_edit_history ON prompts;
CREATE TRIGGER prompts_edit_history AFTER INSERT OR UPDATE OR DELETE ON prompts FOR EACH ROW EXECUTE FUNCTION log_content_changes();

DROP TRIGGER IF EXISTS learning_content_edit_history ON learning_content;
CREATE TRIGGER learning_content_edit_history AFTER INSERT OR UPDATE OR DELETE ON learning_content FOR EACH ROW EXECUTE FUNCTION log_content_changes();

-- =============================================
-- 9. GRANTS
-- =============================================

GRANT SELECT ON content_lock_history TO authenticated;
GRANT SELECT ON content_edit_history TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON content_edit_sessions TO authenticated;
