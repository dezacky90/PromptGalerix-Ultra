/*
  # Create Membership and Subscription System

  1. New Tables
    - `membership_tiers`
      - `id` (uuid, primary key)
      - `name` (text) - Free, Basic, Premium
      - `slug` (text) - free, basic, premium
      - `price_myr` (numeric) - 0, 15, 29
      - `save_limit` (integer) - 50, 100, null (unlimited)
      - `upload_limit` (integer) - 25, 150, null (unlimited)
      - `storage_mb` (integer) - 100, 500, null (unlimited)
      - `description` (text)
      - `features` (jsonb) - Array of features
      - `is_active` (boolean)
      - `created_at` (timestamptz)

    - `user_subscriptions`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key) - Links to auth.users
      - `tier_id` (uuid, foreign key) - Links to membership_tiers
      - `status` (text) - active, expired, cancelled, trial
      - `subscription_starts_at` (timestamptz)
      - `subscription_ends_at` (timestamptz)
      - `auto_renew` (boolean)
      - `payment_method` (text, nullable)
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS on all tables
    - Users can view their own subscription
    - Only admins can modify tiers and subscriptions
    
  3. Notes
    - Free tier is default for all new users
    - Null limits mean unlimited
    - Trial period can be implemented via status field
*/

-- Create membership_tiers table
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

-- Create user_subscriptions table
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

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_id ON user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_tier_id ON user_subscriptions(tier_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON user_subscriptions(status);

-- Enable RLS
ALTER TABLE membership_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_subscriptions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for membership_tiers (everyone can view tiers)
CREATE POLICY "Anyone can view active membership tiers"
  ON membership_tiers
  FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admins can manage membership tiers"
  ON membership_tiers
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- RLS Policies for user_subscriptions
CREATE POLICY "Users can view their own subscription"
  ON user_subscriptions
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own subscription"
  ON user_subscriptions
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all subscriptions"
  ON user_subscriptions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage all subscriptions"
  ON user_subscriptions
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Insert default membership tiers
INSERT INTO membership_tiers (name, slug, price_myr, save_limit, upload_limit, storage_mb, description, features) VALUES
  ('Free', 'free', 0, 50, 25, 100, 'Perfect for getting started', 
   '["Limited Access", "25 uploads per month", "100MB storage", "Basic support"]'::jsonb),
  ('Basic', 'basic', 15, 100, 150, 500, 'Great for active users',
   '["100 saved prompts", "150 uploads per month", "500MB storage", "Priority support", "Featured uploads"]'::jsonb),
  ('Premium', 'premium', 29, NULL, NULL, NULL, 'Unlimited everything for power users',
   '["Unlimited saved prompts", "Unlimited uploads", "Unlimited storage", "Premium badge", "Priority support", "Featured uploads", "Early access to new features"]'::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- Function to get user's current tier
CREATE OR REPLACE FUNCTION get_user_tier(p_user_id uuid)
RETURNS TABLE(
  tier_name text,
  tier_slug text,
  price_myr numeric,
  save_limit integer,
  upload_limit integer,
  storage_mb integer,
  status text
) 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    mt.name,
    mt.slug,
    mt.price_myr,
    mt.save_limit,
    mt.upload_limit,
    mt.storage_mb,
    us.status
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
  AND us.status = 'active';
END;
$$;