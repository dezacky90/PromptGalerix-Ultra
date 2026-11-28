/*
  # Create User Roles System

  1. Schema Updates
    - Add `user_role` column to user_profiles table
      - Values: 'user' (default), 'contributor', 'affiliate', 'admin'
    - Add `role_assigned_at` timestamp to track when role was granted
    - Add `role_assigned_by` to track which admin assigned the role

  2. New Tables
    - `contributor_profiles`
      - Extended profile data for contributors
      - Tracks submissions stats, earnings, rating
      - Stores contributor-specific settings

    - `affiliate_profiles`
      - Extended profile data for affiliates
      - Tracks commission settings, payout preferences
      - Stores affiliate-specific configuration

    - `role_applications`
      - Tracks user applications for contributor/affiliate roles
      - Includes application status and admin review notes
      - Stores justification and credentials

  3. Security
    - Enable RLS on all new tables
    - Users can view their own role data
    - Only admins can assign roles and review applications
    - Role-specific data is isolated per user

  4. Functions
    - Helper functions to check user roles
    - Functions to handle role assignment and validation
*/

-- Add role columns to user_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'user_role'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN user_role text DEFAULT 'user' CHECK (user_role IN ('user', 'contributor', 'affiliate', 'admin'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'role_assigned_at'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN role_assigned_at timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'role_assigned_by'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN role_assigned_by uuid;
  END IF;
END $$;

-- Create contributor_profiles table
CREATE TABLE IF NOT EXISTS contributor_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  total_submissions integer DEFAULT 0,
  approved_submissions integer DEFAULT 0,
  rejected_submissions integer DEFAULT 0,
  pending_submissions integer DEFAULT 0,
  total_earnings numeric(10,2) DEFAULT 0.00,
  pending_earnings numeric(10,2) DEFAULT 0.00,
  paid_earnings numeric(10,2) DEFAULT 0.00,
  contributor_rating numeric(3,2) DEFAULT 0.00,
  specialization text[] DEFAULT '{}',
  bio text,
  portfolio_url text,
  social_links jsonb DEFAULT '{}'::jsonb,
  payout_method text DEFAULT 'bank_transfer',
  payout_details jsonb DEFAULT '{}'::jsonb,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create affiliate_profiles table
CREATE TABLE IF NOT EXISTS affiliate_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  commission_rate numeric(5,2) DEFAULT 20.00,
  total_referrals integer DEFAULT 0,
  active_referrals integer DEFAULT 0,
  total_earnings numeric(10,2) DEFAULT 0.00,
  pending_earnings numeric(10,2) DEFAULT 0.00,
  paid_earnings numeric(10,2) DEFAULT 0.00,
  minimum_payout numeric(10,2) DEFAULT 50.00,
  payout_method text DEFAULT 'bank_transfer',
  payout_details jsonb DEFAULT '{}'::jsonb,
  marketing_materials jsonb DEFAULT '{}'::jsonb,
  custom_landing_page text,
  tracking_domain text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create role_applications table
CREATE TABLE IF NOT EXISTS role_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requested_role text NOT NULL CHECK (requested_role IN ('contributor', 'affiliate')),
  application_status text DEFAULT 'pending' CHECK (application_status IN ('pending', 'approved', 'rejected')),
  justification text NOT NULL,
  experience text,
  portfolio_url text,
  social_proof jsonb DEFAULT '{}'::jsonb,
  reviewed_by uuid REFERENCES admin_users(id),
  reviewed_at timestamptz,
  review_notes text,
  rejection_reason text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE contributor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE affiliate_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_applications ENABLE ROW LEVEL SECURITY;

-- RLS Policies for contributor_profiles
CREATE POLICY "Users can view their own contributor profile"
  ON contributor_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own contributor profile"
  ON contributor_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all contributor profiles"
  ON contributor_profiles FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can manage all contributor profiles"
  ON contributor_profiles FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

-- RLS Policies for affiliate_profiles
CREATE POLICY "Users can view their own affiliate profile"
  ON affiliate_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own affiliate profile"
  ON affiliate_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all affiliate profiles"
  ON affiliate_profiles FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can manage all affiliate profiles"
  ON affiliate_profiles FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

-- RLS Policies for role_applications
CREATE POLICY "Users can view their own applications"
  ON role_applications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create applications"
  ON role_applications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their pending applications"
  ON role_applications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND application_status = 'pending')
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all applications"
  ON role_applications FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can update all applications"
  ON role_applications FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = auth.uid()))
      AND admin_sessions.expires_at > now()
    )
  );

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_contributor_profiles_user_id ON contributor_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_profiles_user_id ON affiliate_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_role_applications_user_id ON role_applications(user_id);
CREATE INDEX IF NOT EXISTS idx_role_applications_status ON role_applications(application_status);
CREATE INDEX IF NOT EXISTS idx_user_profiles_user_role ON user_profiles(user_role);

-- Create function to check if user has specific role
CREATE OR REPLACE FUNCTION has_user_role(p_user_id uuid, p_role text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT user_role INTO v_role
  FROM user_profiles
  WHERE id = p_user_id;

  RETURN v_role = p_role;
END;
$$;

-- Create function to assign role to user
CREATE OR REPLACE FUNCTION assign_user_role(
  p_user_id uuid,
  p_role text,
  p_assigned_by uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  -- Verify admin permissions
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_id IN (SELECT id FROM admin_users WHERE email = (SELECT email FROM auth.users WHERE id = p_assigned_by))
    AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'Unauthorized: Admin access required'
    );
  END IF;

  -- Update user role
  UPDATE user_profiles
  SET
    user_role = p_role,
    role_assigned_at = now(),
    role_assigned_by = p_assigned_by
  WHERE id = p_user_id;

  -- Create contributor profile if role is contributor
  IF p_role = 'contributor' THEN
    INSERT INTO contributor_profiles (user_id)
    VALUES (p_user_id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  -- Create affiliate profile if role is affiliate
  IF p_role = 'affiliate' THEN
    INSERT INTO affiliate_profiles (user_id)
    VALUES (p_user_id)
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Role assigned successfully'
  );
END;
$$;

-- Create trigger to update updated_at
CREATE OR REPLACE FUNCTION update_role_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_contributor_profiles_updated_at
BEFORE UPDATE ON contributor_profiles
FOR EACH ROW
EXECUTE FUNCTION update_role_updated_at();

CREATE TRIGGER trigger_affiliate_profiles_updated_at
BEFORE UPDATE ON affiliate_profiles
FOR EACH ROW
EXECUTE FUNCTION update_role_updated_at();

CREATE TRIGGER trigger_role_applications_updated_at
BEFORE UPDATE ON role_applications
FOR EACH ROW
EXECUTE FUNCTION update_role_updated_at();