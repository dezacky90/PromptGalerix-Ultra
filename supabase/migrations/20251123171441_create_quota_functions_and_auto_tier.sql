/*
  # Create Quota Check Functions and Auto-Assign Free Tier

  1. Functions
    - `check_can_save()` - Check if user can save more prompts
    - `check_can_upload()` - Check if user can upload more prompts
    - `get_user_quota_status()` - Get current quota usage
    - `assign_free_tier()` - Auto-assign free tier to new users

  2. Triggers
    - Auto-assign free tier when user profile created

  3. Security
    - All functions use SECURITY DEFINER
    - Proper search_path set

  4. Notes
    - Free tier assigned automatically
    - Quota checks return boolean + message
*/

-- Function to assign free tier to new user
CREATE OR REPLACE FUNCTION assign_free_tier()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_free_tier_id uuid;
BEGIN
  -- Get the Free tier ID
  SELECT id INTO v_free_tier_id
  FROM membership_tiers
  WHERE slug = 'free'
  LIMIT 1;
  
  -- Create subscription for new user
  IF v_free_tier_id IS NOT NULL THEN
    INSERT INTO user_subscriptions (user_id, tier_id, status)
    VALUES (NEW.id, v_free_tier_id, 'active')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger to auto-assign free tier
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger 
    WHERE tgname = 'trigger_assign_free_tier'
  ) THEN
    CREATE TRIGGER trigger_assign_free_tier
      AFTER INSERT ON user_profiles
      FOR EACH ROW
      EXECUTE FUNCTION assign_free_tier();
  END IF;
END $$;

-- Function to check if user can save more prompts
CREATE OR REPLACE FUNCTION check_can_save(p_user_id uuid)
RETURNS TABLE(
  can_save boolean,
  current_saves integer,
  save_limit integer,
  message text
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_current_saves integer;
  v_save_limit integer;
  v_tier_slug text;
BEGIN
  -- Get user's current tier and limits
  SELECT 
    mt.save_limit,
    mt.slug
  INTO v_save_limit, v_tier_slug
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
    AND us.status = 'active';
  
  -- If no tier found, deny
  IF v_tier_slug IS NULL THEN
    RETURN QUERY SELECT 
      false, 
      0::integer, 
      0::integer, 
      'No active subscription found'::text;
    RETURN;
  END IF;
  
  -- Count current saves
  SELECT COUNT(*) INTO v_current_saves
  FROM user_saved_prompts
  WHERE user_id = p_user_id;
  
  -- If unlimited (NULL limit), allow
  IF v_save_limit IS NULL THEN
    RETURN QUERY SELECT 
      true, 
      v_current_saves, 
      NULL::integer, 
      'Unlimited saves available'::text;
    RETURN;
  END IF;
  
  -- Check if under limit
  IF v_current_saves < v_save_limit THEN
    RETURN QUERY SELECT 
      true, 
      v_current_saves, 
      v_save_limit, 
      'Can save more prompts'::text;
  ELSE
    RETURN QUERY SELECT 
      false, 
      v_current_saves, 
      v_save_limit, 
      'Save limit reached. Upgrade to save more!'::text;
  END IF;
END;
$$;

-- Function to check if user can upload more prompts this month
CREATE OR REPLACE FUNCTION check_can_upload(p_user_id uuid)
RETURNS TABLE(
  can_upload boolean,
  current_uploads integer,
  upload_limit integer,
  tier_slug text,
  message text
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_current_uploads integer;
  v_upload_limit integer;
  v_tier_slug text;
  v_month integer;
  v_year integer;
BEGIN
  v_month := EXTRACT(MONTH FROM CURRENT_DATE);
  v_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  -- Get user's current tier and limits
  SELECT 
    mt.upload_limit,
    mt.slug
  INTO v_upload_limit, v_tier_slug
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
    AND us.status = 'active';
  
  -- If no tier found, deny
  IF v_tier_slug IS NULL THEN
    RETURN QUERY SELECT 
      false, 
      0::integer, 
      0::integer, 
      'none'::text,
      'No active subscription found'::text;
    RETURN;
  END IF;
  
  -- Only Basic and Premium can upload
  IF v_tier_slug = 'free' THEN
    RETURN QUERY SELECT 
      false, 
      0::integer, 
      v_upload_limit, 
      v_tier_slug,
      'Upgrade to Basic or Premium to upload prompts'::text;
    RETURN;
  END IF;
  
  -- Get current month's upload count
  SELECT COALESCE(uploads_count, 0) INTO v_current_uploads
  FROM user_usage_stats
  WHERE user_id = p_user_id
    AND month = v_month
    AND year = v_year;
  
  IF NOT FOUND THEN
    v_current_uploads := 0;
  END IF;
  
  -- If unlimited (NULL limit), allow
  IF v_upload_limit IS NULL THEN
    RETURN QUERY SELECT 
      true, 
      v_current_uploads, 
      NULL::integer, 
      v_tier_slug,
      'Unlimited uploads available'::text;
    RETURN;
  END IF;
  
  -- Check if under limit
  IF v_current_uploads < v_upload_limit THEN
    RETURN QUERY SELECT 
      true, 
      v_current_uploads, 
      v_upload_limit, 
      v_tier_slug,
      'Can upload more prompts'::text;
  ELSE
    RETURN QUERY SELECT 
      false, 
      v_current_uploads, 
      v_upload_limit, 
      v_tier_slug,
      'Monthly upload limit reached. Upgrade for more!'::text;
  END IF;
END;
$$;

-- Function to get user's full quota status
CREATE OR REPLACE FUNCTION get_user_quota_status(p_user_id uuid)
RETURNS TABLE(
  tier_name text,
  tier_slug text,
  price_myr numeric,
  current_saves integer,
  save_limit integer,
  current_uploads integer,
  upload_limit integer,
  storage_used_mb numeric,
  storage_limit_mb integer,
  can_save boolean,
  can_upload boolean
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_month integer;
  v_year integer;
  v_current_saves integer;
  v_current_uploads integer;
  v_storage_used numeric;
BEGIN
  v_month := EXTRACT(MONTH FROM CURRENT_DATE);
  v_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  -- Get current saves count
  SELECT COUNT(*) INTO v_current_saves
  FROM user_saved_prompts
  WHERE user_id = p_user_id;
  
  -- Get current uploads count
  SELECT COALESCE(uploads_count, 0) INTO v_current_uploads
  FROM user_usage_stats
  WHERE user_id = p_user_id
    AND month = v_month
    AND year = v_year;
  
  IF NOT FOUND THEN
    v_current_uploads := 0;
  END IF;
  
  -- Get storage used
  SELECT COALESCE(storage_used_mb, 0) INTO v_storage_used
  FROM user_usage_stats
  WHERE user_id = p_user_id
    AND month = v_month
    AND year = v_year;
  
  IF NOT FOUND THEN
    v_storage_used := 0;
  END IF;
  
  -- Get tier info and calculate permissions
  RETURN QUERY
  SELECT 
    mt.name,
    mt.slug,
    mt.price_myr,
    v_current_saves,
    mt.save_limit,
    v_current_uploads,
    mt.upload_limit,
    v_storage_used,
    mt.storage_mb,
    CASE 
      WHEN mt.save_limit IS NULL THEN true
      WHEN v_current_saves < mt.save_limit THEN true
      ELSE false
    END as can_save,
    CASE 
      WHEN mt.slug = 'free' THEN false
      WHEN mt.upload_limit IS NULL THEN true
      WHEN v_current_uploads < mt.upload_limit THEN true
      ELSE false
    END as can_upload
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
    AND us.status = 'active';
END;
$$;