/*
  # Create Premium Features System

  1. New Tables
    - `affiliate_referrals`
      - Tracks referral codes, clicks, signups, and conversions
      - Links referrer to referred user
      - Tracks commission earnings and payout status
    
    - `user_galleries`
      - Stores user's custom prompt collections (My Gallerix)
      - Supports public/private galleries with custom themes
      - Tracks views, likes, and featured status
    
    - `prompt_submissions`
      - Stores user-submitted prompts awaiting approval (Contributor)
      - Includes review status, feedback, and approval workflow
      - Links approved submissions to main prompts table

  2. Updates to Existing Tables
    - Add `referral_code` to user_profiles (unique code per user)
    - Add `referred_by` to user_profiles (track who referred them)
    - Add `contributor_points` to user_profiles (gamification)

  3. Security
    - Enable RLS on all new tables
    - Users can only manage their own galleries and submissions
    - Admins have full access to review submissions and manage features
    - Referral data is protected but viewable by referrer

  4. Indexes
    - Add indexes for performance on frequently queried fields
*/

-- Add referral tracking fields to user_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'referral_code'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN referral_code text UNIQUE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'referred_by'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN referred_by uuid REFERENCES auth.users(id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'contributor_points'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN contributor_points integer DEFAULT 0;
  END IF;
END $$;

-- Create affiliate_referrals table
CREATE TABLE IF NOT EXISTS affiliate_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code text NOT NULL,
  click_count integer DEFAULT 0,
  signup_completed boolean DEFAULT false,
  subscription_created boolean DEFAULT false,
  commission_amount numeric(10,2) DEFAULT 0.00,
  commission_paid boolean DEFAULT false,
  payout_date timestamptz,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create user_galleries table
CREATE TABLE IF NOT EXISTS user_galleries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  slug text UNIQUE NOT NULL,
  cover_image_url text,
  theme text DEFAULT 'default',
  is_public boolean DEFAULT false,
  is_featured boolean DEFAULT false,
  view_count integer DEFAULT 0,
  like_count integer DEFAULT 0,
  prompt_count integer DEFAULT 0,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create gallery_items table to store prompts in galleries
CREATE TABLE IF NOT EXISTS gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid REFERENCES user_galleries(id) ON DELETE CASCADE,
  prompt_id uuid REFERENCES prompts(id) ON DELETE CASCADE,
  order_index integer DEFAULT 0,
  notes text,
  added_at timestamptz DEFAULT now(),
  UNIQUE(gallery_id, prompt_id)
);

-- Create prompt_submissions table
CREATE TABLE IF NOT EXISTS prompt_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  tags text[] DEFAULT '{}',
  image_url text,
  image_path text,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revision_requested')),
  reviewed_by uuid REFERENCES admin_users(id),
  reviewed_at timestamptz,
  review_notes text,
  approved_prompt_id uuid REFERENCES prompts(id),
  rejection_reason text,
  revision_notes text,
  submission_count integer DEFAULT 1,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create gallery_likes table
CREATE TABLE IF NOT EXISTS gallery_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gallery_id uuid REFERENCES user_galleries(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(gallery_id, user_id)
);

-- Enable RLS
ALTER TABLE affiliate_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_galleries ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE prompt_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE gallery_likes ENABLE ROW LEVEL SECURITY;

-- RLS Policies for affiliate_referrals
CREATE POLICY "Users can view their own referral data"
  ON affiliate_referrals FOR SELECT
  TO authenticated
  USING (referrer_id = auth.uid());

CREATE POLICY "Admins can view all referral data"
  ON affiliate_referrals FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "System can insert referral records"
  ON affiliate_referrals FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Admins can update referral data"
  ON affiliate_referrals FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

-- RLS Policies for user_galleries
CREATE POLICY "Users can view public galleries"
  ON user_galleries FOR SELECT
  TO authenticated
  USING (is_public = true OR user_id = auth.uid());

CREATE POLICY "Users can create their own galleries"
  ON user_galleries FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own galleries"
  ON user_galleries FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can delete their own galleries"
  ON user_galleries FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Admins can manage all galleries"
  ON user_galleries FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

-- RLS Policies for gallery_items
CREATE POLICY "Users can view items in accessible galleries"
  ON gallery_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_galleries
      WHERE user_galleries.id = gallery_items.gallery_id
      AND (user_galleries.is_public = true OR user_galleries.user_id = auth.uid())
    )
  );

CREATE POLICY "Users can manage items in their galleries"
  ON gallery_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_galleries
      WHERE user_galleries.id = gallery_items.gallery_id
      AND user_galleries.user_id = auth.uid()
    )
  );

-- RLS Policies for prompt_submissions
CREATE POLICY "Users can view their own submissions"
  ON prompt_submissions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Users can create submissions"
  ON prompt_submissions FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their pending submissions"
  ON prompt_submissions FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Admins can view all submissions"
  ON prompt_submissions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can update all submissions"
  ON prompt_submissions FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

-- RLS Policies for gallery_likes
CREATE POLICY "Users can view likes on accessible galleries"
  ON gallery_likes FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM user_galleries
      WHERE user_galleries.id = gallery_likes.gallery_id
      AND (user_galleries.is_public = true OR user_galleries.user_id = auth.uid())
    )
  );

CREATE POLICY "Users can like galleries"
  ON gallery_likes FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can unlike galleries"
  ON gallery_likes FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_referrer_id ON affiliate_referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_referred_user_id ON affiliate_referrals(referred_user_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_referral_code ON affiliate_referrals(referral_code);
CREATE INDEX IF NOT EXISTS idx_user_galleries_user_id ON user_galleries(user_id);
CREATE INDEX IF NOT EXISTS idx_user_galleries_slug ON user_galleries(slug);
CREATE INDEX IF NOT EXISTS idx_user_galleries_is_public ON user_galleries(is_public);
CREATE INDEX IF NOT EXISTS idx_gallery_items_gallery_id ON gallery_items(gallery_id);
CREATE INDEX IF NOT EXISTS idx_gallery_items_prompt_id ON gallery_items(prompt_id);
CREATE INDEX IF NOT EXISTS idx_prompt_submissions_user_id ON prompt_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_prompt_submissions_status ON prompt_submissions(status);
CREATE INDEX IF NOT EXISTS idx_gallery_likes_gallery_id ON gallery_likes(gallery_id);
CREATE INDEX IF NOT EXISTS idx_gallery_likes_user_id ON gallery_likes(user_id);

-- Create function to generate unique referral code
CREATE OR REPLACE FUNCTION generate_referral_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_exists boolean;
BEGIN
  LOOP
    -- Generate 8-character alphanumeric code
    v_code := upper(substring(md5(random()::text || clock_timestamp()::text) from 1 for 8));
    
    -- Check if code already exists
    SELECT EXISTS(SELECT 1 FROM user_profiles WHERE referral_code = v_code) INTO v_exists;
    
    EXIT WHEN NOT v_exists;
  END LOOP;
  
  RETURN v_code;
END;
$$;

-- Create trigger to auto-generate referral codes for existing users
CREATE OR REPLACE FUNCTION auto_generate_referral_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.referral_code IS NULL THEN
    NEW.referral_code := generate_referral_code();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_auto_generate_referral_code
BEFORE INSERT OR UPDATE ON user_profiles
FOR EACH ROW
EXECUTE FUNCTION auto_generate_referral_code();

-- Generate referral codes for existing users
UPDATE user_profiles
SET referral_code = generate_referral_code()
WHERE referral_code IS NULL;
