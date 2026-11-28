/*
  # Batch 3: Membership System, Saved Prompts, Usage Tracking, Quotas, Auto Free Tier

  1. Create membership_tiers and user_subscriptions tables
  2. Add new columns to prompts (user_id, is_public, save_count, share_count, view_count, share_enabled)
  3. Create user_saved_prompts, saved_collections, collection_items tables
  4. Create user_usage_stats and prompt_shares tables
  5. Create quota check functions
  6. Auto-assign free tier to new users
  7. Create get_user_tier, get_user_status, update_user_last_login functions
  8. Add increment_prompt_views function
*/

-- =============================================
-- 1. ADD COLUMNS TO PROMPTS
-- =============================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'user_id') THEN
    ALTER TABLE prompts ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'is_public') THEN
    ALTER TABLE prompts ADD COLUMN is_public boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'save_count') THEN
    ALTER TABLE prompts ADD COLUMN save_count integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'share_count') THEN
    ALTER TABLE prompts ADD COLUMN share_count integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'view_count') THEN
    ALTER TABLE prompts ADD COLUMN view_count integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'prompts' AND column_name = 'share_enabled') THEN
    ALTER TABLE prompts ADD COLUMN share_enabled boolean DEFAULT true;
  END IF;
END $$;

-- =============================================
-- 2. CREATE MEMBERSHIP TIERS
-- =============================================

CREATE TABLE IF NOT EXISTS membership_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  price_myr numeric NOT NULL DEFAULT 0,
  save_limit integer,
  upload_limit integer,
  storage_mb integer,
  description text,
  features jsonb DEFAULT '[]'::jsonb,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tier_id uuid NOT NULL REFERENCES membership_tiers(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active',
  subscription_starts_at timestamptz DEFAULT now(),
  subscription_ends_at timestamptz,
  auto_renew boolean DEFAULT false,
  payment_method text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_id ON user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON user_subscriptions(status);

ALTER TABLE membership_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_subscriptions ENABLE ROW LEVEL SECURITY;

-- Membership tiers: everyone can view
DROP POLICY IF EXISTS "Anyone can view active membership tiers" ON membership_tiers;
CREATE POLICY "Anyone can view active membership tiers"
  ON membership_tiers FOR SELECT TO public USING (is_active = true);

DROP POLICY IF EXISTS "Admins can manage membership tiers" ON membership_tiers;
CREATE POLICY "Admins can manage membership tiers"
  ON membership_tiers FOR ALL TO authenticated
  USING (check_admin_session_from_headers())
  WITH CHECK (check_admin_session_from_headers());

-- User subscriptions
DROP POLICY IF EXISTS "Users can view their own subscription" ON user_subscriptions;
CREATE POLICY "Users can view their own subscription"
  ON user_subscriptions FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own subscription" ON user_subscriptions;
CREATE POLICY "Users can insert their own subscription"
  ON user_subscriptions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all subscriptions" ON user_subscriptions;
CREATE POLICY "Admins can view all subscriptions"
  ON user_subscriptions FOR SELECT TO authenticated
  USING (check_admin_session_from_headers());

DROP POLICY IF EXISTS "Admins can manage all subscriptions" ON user_subscriptions;
CREATE POLICY "Admins can manage all subscriptions"
  ON user_subscriptions FOR ALL TO authenticated
  USING (check_admin_session_from_headers())
  WITH CHECK (check_admin_session_from_headers());

-- Allow anon to read subscriptions (for tier checking)
DROP POLICY IF EXISTS "Anon can read subscriptions" ON user_subscriptions;
CREATE POLICY "Anon can read subscriptions"
  ON user_subscriptions FOR SELECT TO anon
  USING (true);

-- Insert default tiers
INSERT INTO membership_tiers (name, slug, price_myr, save_limit, upload_limit, storage_mb, description, features) VALUES
  ('Free', 'free', 0, 50, 25, 100, 'Perfect for getting started', '["Limited Access", "25 uploads per month", "100MB storage", "Basic support"]'::jsonb),
  ('Basic', 'basic', 15, 100, 150, 500, 'Great for active users', '["100 saved prompts", "150 uploads per month", "500MB storage", "Priority support", "Featured uploads"]'::jsonb),
  ('Premium', 'premium', 29, NULL, NULL, NULL, 'Unlimited everything for power users', '["Unlimited saved prompts", "Unlimited uploads", "Unlimited storage", "Premium badge", "Priority support", "Featured uploads", "Early access to new features"]'::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- get_user_tier function
CREATE OR REPLACE FUNCTION get_user_tier(p_user_id uuid)
RETURNS TABLE(tier_name text, tier_slug text, price_myr numeric, save_limit integer, upload_limit integer, storage_mb integer, status text)
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT mt.name, mt.slug, mt.price_myr, mt.save_limit, mt.upload_limit, mt.storage_mb, us.status
  FROM user_subscriptions us JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id AND us.status = 'active';
END;
$$;

-- =============================================
-- 3. CREATE SAVED PROMPTS & COLLECTIONS
-- =============================================

CREATE TABLE IF NOT EXISTS user_saved_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt_id uuid NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  notes text,
  saved_at timestamptz DEFAULT now(),
  UNIQUE(user_id, prompt_id)
);

CREATE TABLE IF NOT EXISTS saved_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  icon text DEFAULT 'bookmark',
  is_public boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS collection_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES saved_collections(id) ON DELETE CASCADE,
  prompt_id uuid NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  order_index integer DEFAULT 0,
  added_at timestamptz DEFAULT now(),
  UNIQUE(collection_id, prompt_id)
);

CREATE INDEX IF NOT EXISTS idx_prompts_user_id ON prompts(user_id);
CREATE INDEX IF NOT EXISTS idx_user_saved_prompts_user_id ON user_saved_prompts(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_collections_user_id ON saved_collections(user_id);

ALTER TABLE user_saved_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own saved prompts" ON user_saved_prompts;
CREATE POLICY "Users can view their own saved prompts"
  ON user_saved_prompts FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can save prompts" ON user_saved_prompts;
CREATE POLICY "Users can save prompts"
  ON user_saved_prompts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete their own saved prompts" ON user_saved_prompts;
CREATE POLICY "Users can delete their own saved prompts"
  ON user_saved_prompts FOR DELETE TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their saved prompt notes" ON user_saved_prompts;
CREATE POLICY "Users can update their saved prompt notes"
  ON user_saved_prompts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view their own collections" ON saved_collections;
CREATE POLICY "Users can view their own collections"
  ON saved_collections FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can create their own collections" ON saved_collections;
CREATE POLICY "Users can create their own collections"
  ON saved_collections FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their own collections" ON saved_collections;
CREATE POLICY "Users can update their own collections"
  ON saved_collections FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can delete their own collections" ON saved_collections;
CREATE POLICY "Users can delete their own collections"
  ON saved_collections FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- =============================================
-- 4. CREATE USAGE TRACKING
-- =============================================

CREATE TABLE IF NOT EXISTS user_usage_stats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  month integer NOT NULL,
  year integer NOT NULL,
  uploads_count integer DEFAULT 0,
  saves_count_total integer DEFAULT 0,
  storage_used_mb numeric DEFAULT 0,
  last_upload_at timestamptz,
  last_save_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, month, year)
);

ALTER TABLE user_usage_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own usage stats" ON user_usage_stats;
CREATE POLICY "Users can view their own usage stats"
  ON user_usage_stats FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert their own usage stats" ON user_usage_stats;
CREATE POLICY "Users can insert their own usage stats"
  ON user_usage_stats FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their own usage stats" ON user_usage_stats;
CREATE POLICY "Users can update their own usage stats"
  ON user_usage_stats FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- =============================================
-- 5. AUTO-ASSIGN FREE TIER
-- =============================================

CREATE OR REPLACE FUNCTION assign_free_tier()
RETURNS TRIGGER SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_free_tier_id uuid;
BEGIN
  SELECT id INTO v_free_tier_id FROM membership_tiers WHERE slug = 'free' LIMIT 1;
  IF v_free_tier_id IS NOT NULL THEN
    INSERT INTO user_subscriptions (user_id, tier_id, status)
    VALUES (NEW.id, v_free_tier_id, 'active')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_assign_free_tier') THEN
    CREATE TRIGGER trigger_assign_free_tier
      AFTER INSERT ON user_profiles
      FOR EACH ROW EXECUTE FUNCTION assign_free_tier();
  END IF;
END $$;

-- =============================================
-- 6. QUOTA FUNCTIONS
-- =============================================

CREATE OR REPLACE FUNCTION check_can_save(p_user_id uuid)
RETURNS TABLE(can_save boolean, current_saves integer, save_limit integer, message text)
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_current_saves integer; v_save_limit integer; v_tier_slug text;
BEGIN
  SELECT mt.save_limit, mt.slug INTO v_save_limit, v_tier_slug
  FROM user_subscriptions us JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id AND us.status = 'active';
  IF v_tier_slug IS NULL THEN
    RETURN QUERY SELECT false, 0, 0, 'No active subscription found'::text; RETURN;
  END IF;
  SELECT COUNT(*) INTO v_current_saves FROM user_saved_prompts WHERE user_id = p_user_id;
  IF v_save_limit IS NULL THEN
    RETURN QUERY SELECT true, v_current_saves, NULL::integer, 'Unlimited saves available'::text; RETURN;
  END IF;
  IF v_current_saves < v_save_limit THEN
    RETURN QUERY SELECT true, v_current_saves, v_save_limit, 'Can save more prompts'::text;
  ELSE
    RETURN QUERY SELECT false, v_current_saves, v_save_limit, 'Save limit reached. Upgrade to save more!'::text;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION check_can_upload(p_user_id uuid)
RETURNS TABLE(can_upload boolean, current_uploads integer, upload_limit integer, tier_slug text, message text)
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_current_uploads integer; v_upload_limit integer; v_tier_slug text; v_month integer; v_year integer;
BEGIN
  v_month := EXTRACT(MONTH FROM CURRENT_DATE);
  v_year := EXTRACT(YEAR FROM CURRENT_DATE);
  SELECT mt.upload_limit, mt.slug INTO v_upload_limit, v_tier_slug
  FROM user_subscriptions us JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id AND us.status = 'active';
  IF v_tier_slug IS NULL THEN
    RETURN QUERY SELECT false, 0, 0, 'none'::text, 'No active subscription found'::text; RETURN;
  END IF;
  IF v_tier_slug = 'free' THEN
    RETURN QUERY SELECT false, 0, v_upload_limit, v_tier_slug, 'Upgrade to Basic or Premium to upload prompts'::text; RETURN;
  END IF;
  SELECT COALESCE(uploads_count, 0) INTO v_current_uploads FROM user_usage_stats WHERE user_id = p_user_id AND month = v_month AND year = v_year;
  IF NOT FOUND THEN v_current_uploads := 0; END IF;
  IF v_upload_limit IS NULL THEN
    RETURN QUERY SELECT true, v_current_uploads, NULL::integer, v_tier_slug, 'Unlimited uploads available'::text; RETURN;
  END IF;
  IF v_current_uploads < v_upload_limit THEN
    RETURN QUERY SELECT true, v_current_uploads, v_upload_limit, v_tier_slug, 'Can upload more prompts'::text;
  ELSE
    RETURN QUERY SELECT false, v_current_uploads, v_upload_limit, v_tier_slug, 'Monthly upload limit reached. Upgrade for more!'::text;
  END IF;
END;
$$;

-- =============================================
-- 7. USER STATUS & LAST LOGIN FUNCTIONS
-- =============================================

CREATE OR REPLACE FUNCTION get_user_status(p_user_id uuid)
RETURNS TABLE(status text, rejection_reason text)
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY SELECT up.status, up.rejection_reason
  FROM user_profiles up WHERE up.id = p_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION update_user_last_login(p_user_id uuid)
RETURNS void
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  UPDATE user_profiles SET updated_at = now() WHERE id = p_user_id;
END;
$$;

-- =============================================
-- 8. INCREMENT PROMPT VIEWS
-- =============================================

CREATE OR REPLACE FUNCTION increment_prompt_views(p_prompt_id uuid)
RETURNS void
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  UPDATE prompts SET view_count = view_count + 1 WHERE id = p_prompt_id;
END;
$$;

-- =============================================
-- 9. SAVE/UNSAVE TRIGGERS
-- =============================================

CREATE OR REPLACE FUNCTION increment_save_count()
RETURNS TRIGGER SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  UPDATE prompts SET save_count = save_count + 1 WHERE id = NEW.prompt_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_increment_save_count ON user_saved_prompts;
CREATE TRIGGER trigger_increment_save_count
  AFTER INSERT ON user_saved_prompts FOR EACH ROW EXECUTE FUNCTION increment_save_count();

CREATE OR REPLACE FUNCTION decrement_save_count()
RETURNS TRIGGER SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  UPDATE prompts SET save_count = GREATEST(0, save_count - 1) WHERE id = OLD.prompt_id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trigger_decrement_save_count ON user_saved_prompts;
CREATE TRIGGER trigger_decrement_save_count
  AFTER DELETE ON user_saved_prompts FOR EACH ROW EXECUTE FUNCTION decrement_save_count();

-- =============================================
-- 10. GRANTS
-- =============================================

GRANT SELECT ON membership_tiers TO anon, authenticated;
GRANT SELECT ON user_subscriptions TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_saved_prompts TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_collections TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON collection_items TO authenticated;
GRANT SELECT, INSERT, UPDATE ON user_usage_stats TO authenticated;
