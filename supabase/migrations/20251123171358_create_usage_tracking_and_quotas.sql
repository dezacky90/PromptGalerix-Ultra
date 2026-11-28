/*
  # Create Usage Tracking and Quota System

  1. New Tables
    - `user_usage_stats`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key)
      - `month` (integer) - Month number (1-12)
      - `year` (integer) - Year
      - `uploads_count` (integer) - Uploads this month
      - `saves_count_total` (integer) - Total saves (all time)
      - `storage_used_mb` (numeric) - Storage used in MB
      - `last_upload_at` (timestamptz)
      - `last_save_at` (timestamptz)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)
      - UNIQUE(user_id, month, year)

    - `prompt_shares`
      - `id` (uuid, primary key)
      - `prompt_id` (uuid, foreign key)
      - `user_id` (uuid, foreign key, nullable) - Who shared
      - `platform` (text) - whatsapp, telegram, twitter, etc
      - `shared_at` (timestamptz)

  2. Security
    - Enable RLS on all tables
    - Users can view their own stats
    - Admins can view all stats

  3. Notes
    - Monthly quotas reset on 1st of each month
    - Storage is cumulative
    - Share tracking for analytics
*/

-- Create user_usage_stats table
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

-- Create prompt_shares table
CREATE TABLE IF NOT EXISTS prompt_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id uuid NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  platform text NOT NULL,
  shared_at timestamptz DEFAULT now()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_usage_stats_user_id ON user_usage_stats(user_id);
CREATE INDEX IF NOT EXISTS idx_user_usage_stats_month_year ON user_usage_stats(month, year);
CREATE INDEX IF NOT EXISTS idx_prompt_shares_prompt_id ON prompt_shares(prompt_id);
CREATE INDEX IF NOT EXISTS idx_prompt_shares_user_id ON prompt_shares(user_id);
CREATE INDEX IF NOT EXISTS idx_prompt_shares_platform ON prompt_shares(platform);

-- Enable RLS
ALTER TABLE user_usage_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE prompt_shares ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_usage_stats
CREATE POLICY "Users can view their own usage stats"
  ON user_usage_stats
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own usage stats"
  ON user_usage_stats
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own usage stats"
  ON user_usage_stats
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all usage stats"
  ON user_usage_stats
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- RLS Policies for prompt_shares
CREATE POLICY "Users can view their own shares"
  ON prompt_shares
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Anyone can insert shares"
  ON prompt_shares
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Admins can view all shares"
  ON prompt_shares
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Function to get or create current month usage stats
CREATE OR REPLACE FUNCTION get_or_create_usage_stats(p_user_id uuid)
RETURNS user_usage_stats
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_month integer;
  v_year integer;
  v_stats user_usage_stats;
BEGIN
  v_month := EXTRACT(MONTH FROM CURRENT_DATE);
  v_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  SELECT * INTO v_stats
  FROM user_usage_stats
  WHERE user_id = p_user_id
    AND month = v_month
    AND year = v_year;
  
  IF NOT FOUND THEN
    INSERT INTO user_usage_stats (user_id, month, year)
    VALUES (p_user_id, v_month, v_year)
    RETURNING * INTO v_stats;
  END IF;
  
  RETURN v_stats;
END;
$$;

-- Function to increment upload count
CREATE OR REPLACE FUNCTION increment_upload_count(p_user_id uuid)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_month integer;
  v_year integer;
BEGIN
  v_month := EXTRACT(MONTH FROM CURRENT_DATE);
  v_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  INSERT INTO user_usage_stats (user_id, month, year, uploads_count, last_upload_at)
  VALUES (p_user_id, v_month, v_year, 1, now())
  ON CONFLICT (user_id, month, year)
  DO UPDATE SET
    uploads_count = user_usage_stats.uploads_count + 1,
    last_upload_at = now(),
    updated_at = now();
END;
$$;

-- Function to update save count
CREATE OR REPLACE FUNCTION update_save_count(p_user_id uuid)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_month integer;
  v_year integer;
  v_total_saves integer;
BEGIN
  v_month := EXTRACT(MONTH FROM CURRENT_DATE);
  v_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  SELECT COUNT(*) INTO v_total_saves
  FROM user_saved_prompts
  WHERE user_id = p_user_id;
  
  INSERT INTO user_usage_stats (user_id, month, year, saves_count_total, last_save_at)
  VALUES (p_user_id, v_month, v_year, v_total_saves, now())
  ON CONFLICT (user_id, month, year)
  DO UPDATE SET
    saves_count_total = v_total_saves,
    last_save_at = now(),
    updated_at = now();
END;
$$;

-- Trigger to update saves count when user saves prompt
CREATE OR REPLACE FUNCTION trigger_update_save_count()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM update_save_count(NEW.user_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_on_save_prompt
  AFTER INSERT ON user_saved_prompts
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_save_count();

-- Trigger to update saves count when user unsaves prompt
CREATE TRIGGER trigger_on_unsave_prompt
  AFTER DELETE ON user_saved_prompts
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_save_count();

-- Trigger to increment share count
CREATE OR REPLACE FUNCTION increment_share_count()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE prompts
  SET share_count = share_count + 1
  WHERE id = NEW.prompt_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_increment_share_count
  AFTER INSERT ON prompt_shares
  FOR EACH ROW
  EXECUTE FUNCTION increment_share_count();