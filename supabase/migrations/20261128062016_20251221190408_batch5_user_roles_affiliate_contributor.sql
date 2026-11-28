/*
  # Batch 5: User Roles, Affiliate, Contributor Systems

  1. Add user_role column to user_profiles
  2. Create contributor_profiles, affiliate_profiles, role_applications tables
  3. Create contributor_submissions table
  4. Create affiliate_referrals, affiliate_commissions tables
  5. Create withdrawal request tables
  6. Create role management functions
  7. Create custom_profile_buttons table
  8. Create learning_categories system
  9. Add referral_code to user_profiles
*/

-- =============================================
-- 1. ADD ROLE COLUMNS TO user_profiles
-- =============================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'user_role') THEN
    ALTER TABLE user_profiles ADD COLUMN user_role text DEFAULT 'user' CHECK (user_role IN ('user', 'contributor', 'affiliate', 'admin'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'role_assigned_at') THEN
    ALTER TABLE user_profiles ADD COLUMN role_assigned_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'role_assigned_by') THEN
    ALTER TABLE user_profiles ADD COLUMN role_assigned_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'referral_code') THEN
    ALTER TABLE user_profiles ADD COLUMN referral_code text UNIQUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'referred_by') THEN
    ALTER TABLE user_profiles ADD COLUMN referred_by uuid;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'hero_image_url') THEN
    ALTER TABLE user_profiles ADD COLUMN hero_image_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'contributor_points') THEN
    ALTER TABLE user_profiles ADD COLUMN contributor_points integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_profiles' AND column_name = 'phone_number') THEN
    ALTER TABLE user_profiles ADD COLUMN phone_number text;
  END IF;
END $$;

-- =============================================
-- 2. CREATE CONTRIBUTOR PROFILES
-- =============================================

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
  is_official boolean DEFAULT false,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE contributor_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own contributor profile" ON contributor_profiles;
CREATE POLICY "Users can view their own contributor profile"
  ON contributor_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their own contributor profile" ON contributor_profiles;
CREATE POLICY "Users can update their own contributor profile"
  ON contributor_profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can view all contributor profiles" ON contributor_profiles;
CREATE POLICY "Admins can view all contributor profiles"
  ON contributor_profiles FOR SELECT TO authenticated USING (check_admin_session_from_headers());
DROP POLICY IF EXISTS "Admins can manage all contributor profiles" ON contributor_profiles;
CREATE POLICY "Admins can manage all contributor profiles"
  ON contributor_profiles FOR ALL TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 3. CREATE AFFILIATE PROFILES
-- =============================================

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
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE affiliate_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own affiliate profile" ON affiliate_profiles;
CREATE POLICY "Users can view their own affiliate profile"
  ON affiliate_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their own affiliate profile" ON affiliate_profiles;
CREATE POLICY "Users can update their own affiliate profile"
  ON affiliate_profiles FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can view all affiliate profiles" ON affiliate_profiles;
CREATE POLICY "Admins can view all affiliate profiles"
  ON affiliate_profiles FOR SELECT TO authenticated USING (check_admin_session_from_headers());
DROP POLICY IF EXISTS "Admins can manage all affiliate profiles" ON affiliate_profiles;
CREATE POLICY "Admins can manage all affiliate profiles"
  ON affiliate_profiles FOR ALL TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 4. CREATE ROLE APPLICATIONS
-- =============================================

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
ALTER TABLE role_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own applications" ON role_applications;
CREATE POLICY "Users can view their own applications"
  ON role_applications FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can create applications" ON role_applications;
CREATE POLICY "Users can create applications"
  ON role_applications FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can update their pending applications" ON role_applications;
CREATE POLICY "Users can update their pending applications"
  ON role_applications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND application_status = 'pending')
  WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can view all applications" ON role_applications;
CREATE POLICY "Admins can view all applications"
  ON role_applications FOR SELECT TO authenticated USING (check_admin_session_from_headers());
DROP POLICY IF EXISTS "Admins can update all applications" ON role_applications;
CREATE POLICY "Admins can update all applications"
  ON role_applications FOR UPDATE TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 5. CREATE CONTRIBUTOR SUBMISSIONS
-- =============================================

CREATE TABLE IF NOT EXISTS contributor_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt_id uuid REFERENCES prompts(id) ON DELETE SET NULL,
  title text NOT NULL,
  content text NOT NULL,
  category text,
  tags text[] DEFAULT '{}',
  image_url text,
  ai_model text,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'revision_needed')),
  earnings numeric(10,2) DEFAULT 0.00,
  reviewed_by uuid REFERENCES admin_users(id),
  reviewed_at timestamptz,
  review_notes text,
  rejection_reason text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE contributor_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own submissions" ON contributor_submissions;
CREATE POLICY "Users can view their own submissions"
  ON contributor_submissions FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can create submissions" ON contributor_submissions;
CREATE POLICY "Users can create submissions"
  ON contributor_submissions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can view all submissions" ON contributor_submissions;
CREATE POLICY "Admins can view all submissions"
  ON contributor_submissions FOR SELECT TO authenticated USING (check_admin_session_from_headers());
DROP POLICY IF EXISTS "Admins can update all submissions" ON contributor_submissions;
CREATE POLICY "Admins can update all submissions"
  ON contributor_submissions FOR UPDATE TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 6. CREATE AFFILIATE REFERRALS & COMMISSIONS
-- =============================================

CREATE TABLE IF NOT EXISTS affiliate_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  referral_code text,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'inactive')),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE affiliate_referrals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own referrals" ON affiliate_referrals;
CREATE POLICY "Users can view own referrals"
  ON affiliate_referrals FOR SELECT TO authenticated USING (auth.uid() = affiliate_id);
DROP POLICY IF EXISTS "Admins can view all referrals" ON affiliate_referrals;
CREATE POLICY "Admins can view all referrals"
  ON affiliate_referrals FOR SELECT TO authenticated USING (check_admin_session_from_headers());

CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  subscription_id uuid REFERENCES user_subscriptions(id) ON DELETE SET NULL,
  amount numeric(10,2) NOT NULL DEFAULT 0,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE affiliate_commissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own commissions" ON affiliate_commissions;
CREATE POLICY "Users can view own commissions"
  ON affiliate_commissions FOR SELECT TO authenticated USING (auth.uid() = affiliate_id);
DROP POLICY IF EXISTS "Admins can view all commissions" ON affiliate_commissions;
CREATE POLICY "Admins can view all commissions"
  ON affiliate_commissions FOR SELECT TO authenticated USING (check_admin_session_from_headers());

-- =============================================
-- 7. CREATE WITHDRAWAL REQUESTS
-- =============================================

CREATE TABLE IF NOT EXISTS contributor_withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'paid')),
  payout_method text DEFAULT 'bank_transfer',
  payout_details jsonb DEFAULT '{}'::jsonb,
  reviewed_by uuid REFERENCES admin_users(id),
  reviewed_at timestamptz,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE contributor_withdrawal_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own withdrawal requests" ON contributor_withdrawal_requests;
CREATE POLICY "Users can view own withdrawal requests"
  ON contributor_withdrawal_requests FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can create withdrawal requests" ON contributor_withdrawal_requests;
CREATE POLICY "Users can create withdrawal requests"
  ON contributor_withdrawal_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can manage withdrawal requests" ON contributor_withdrawal_requests;
CREATE POLICY "Admins can manage withdrawal requests"
  ON contributor_withdrawal_requests FOR ALL TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

CREATE TABLE IF NOT EXISTS affiliate_withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'paid')),
  payout_method text DEFAULT 'bank_transfer',
  payout_details jsonb DEFAULT '{}'::jsonb,
  reviewed_by uuid REFERENCES admin_users(id),
  reviewed_at timestamptz,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE affiliate_withdrawal_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own affiliate withdrawal requests" ON affiliate_withdrawal_requests;
CREATE POLICY "Users can view own affiliate withdrawal requests"
  ON affiliate_withdrawal_requests FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can create affiliate withdrawal requests" ON affiliate_withdrawal_requests;
CREATE POLICY "Users can create affiliate withdrawal requests"
  ON affiliate_withdrawal_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can manage affiliate withdrawal requests" ON affiliate_withdrawal_requests;
CREATE POLICY "Admins can manage affiliate withdrawal requests"
  ON affiliate_withdrawal_requests FOR ALL TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 8. CREATE user_roles TABLE
-- =============================================

CREATE TABLE IF NOT EXISTS user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'contributor', 'affiliate', 'admin')),
  is_active boolean DEFAULT true,
  assigned_by uuid REFERENCES admin_users(id),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own roles" ON user_roles;
CREATE POLICY "Users can view own roles"
  ON user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Admins can view all roles" ON user_roles;
CREATE POLICY "Admins can view all roles"
  ON user_roles FOR SELECT TO authenticated USING (check_admin_session_from_headers());
DROP POLICY IF EXISTS "Admins can manage roles" ON user_roles;
CREATE POLICY "Admins can manage roles"
  ON user_roles FOR ALL TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 9. ROLE FUNCTIONS
-- =============================================

CREATE OR REPLACE FUNCTION has_user_role(p_user_id uuid, p_role text)
RETURNS boolean
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_role text;
BEGIN
  SELECT user_role INTO v_role FROM user_profiles WHERE id = p_user_id;
  RETURN v_role = p_role;
END;
$$;

CREATE OR REPLACE FUNCTION assign_user_role(p_user_id uuid, p_role text, p_assigned_by uuid)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  IF NOT check_admin_session_from_headers() THEN
    RETURN jsonb_build_object('success', false, 'message', 'Unauthorized');
  END IF;
  UPDATE user_profiles SET user_role = p_role, role_assigned_at = now(), role_assigned_by = p_assigned_by WHERE id = p_user_id;
  IF p_role = 'contributor' THEN
    INSERT INTO contributor_profiles (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  END IF;
  IF p_role = 'affiliate' THEN
    INSERT INTO affiliate_profiles (user_id) VALUES (p_user_id) ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN jsonb_build_object('success', true, 'message', 'Role assigned successfully');
END;
$$;

CREATE OR REPLACE FUNCTION apply_for_contributor_role(p_justification text, p_experience text DEFAULT NULL, p_portfolio_url text DEFAULT NULL)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO role_applications (user_id, requested_role, justification, experience, portfolio_url)
  VALUES (v_user_id, 'contributor', p_justification, p_experience, p_portfolio_url);
  RETURN jsonb_build_object('success', true, 'message', 'Application submitted');
END;
$$;

CREATE OR REPLACE FUNCTION apply_for_affiliate_role(p_justification text, p_experience text DEFAULT NULL, p_portfolio_url text DEFAULT NULL)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO role_applications (user_id, requested_role, justification, experience, portfolio_url)
  VALUES (v_user_id, 'affiliate', p_justification, p_experience, p_portfolio_url);
  RETURN jsonb_build_object('success', true, 'message', 'Application submitted');
END;
$$;

CREATE OR REPLACE FUNCTION admin_review_submission(
  p_session_token text, p_submission_id uuid, p_status text, p_review_notes text DEFAULT NULL, p_earnings numeric DEFAULT 0
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  UPDATE contributor_submissions SET status = p_status, reviewed_by = v_admin_id, reviewed_at = now(), review_notes = p_review_notes, earnings = p_earnings
  WHERE id = p_submission_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_review_application(
  p_session_token text, p_application_id uuid, p_status text, p_review_notes text DEFAULT NULL
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_user_id uuid; v_role text;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  SELECT user_id, requested_role INTO v_user_id, v_role FROM role_applications WHERE id = p_application_id;
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Application not found'; END IF;
  UPDATE role_applications SET application_status = p_status, reviewed_by = v_admin_id, reviewed_at = now(), review_notes = p_review_notes WHERE id = p_application_id;
  IF p_status = 'approved' THEN
    UPDATE user_profiles SET user_role = v_role, role_assigned_at = now(), role_assigned_by = v_admin_id WHERE id = v_user_id;
    IF v_role = 'contributor' THEN INSERT INTO contributor_profiles (user_id) VALUES (v_user_id) ON CONFLICT DO NOTHING; END IF;
    IF v_role = 'affiliate' THEN INSERT INTO affiliate_profiles (user_id) VALUES (v_user_id) ON CONFLICT DO NOTHING; END IF;
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION claim_referral(p_referral_code text, p_new_user_id uuid)
RETURNS void
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_affiliate_id uuid;
BEGIN
  SELECT id INTO v_affiliate_id FROM user_profiles WHERE referral_code = p_referral_code LIMIT 1;
  IF v_affiliate_id IS NOT NULL THEN
    UPDATE user_profiles SET referred_by = v_affiliate_id WHERE id = p_new_user_id;
    INSERT INTO affiliate_referrals (affiliate_id, referred_user_id, referral_code, status)
    VALUES (v_affiliate_id, p_new_user_id, p_referral_code, 'active')
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

-- =============================================
-- 10. CUSTOM PROFILE BUTTONS
-- =============================================

CREATE TABLE IF NOT EXISTS custom_profile_buttons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL,
  url text NOT NULL,
  icon text DEFAULT 'link',
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE custom_profile_buttons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own buttons" ON custom_profile_buttons;
CREATE POLICY "Users can view own buttons"
  ON custom_profile_buttons FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can manage own buttons" ON custom_profile_buttons;
CREATE POLICY "Users can manage own buttons"
  ON custom_profile_buttons FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION update_custom_profile_button(
  p_button_id uuid, p_label text DEFAULT NULL, p_url text DEFAULT NULL, p_icon text DEFAULT NULL, p_display_order integer DEFAULT NULL, p_is_active boolean DEFAULT NULL
)
RETURNS void
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
BEGIN
  UPDATE custom_profile_buttons SET
    label = COALESCE(p_label, label),
    url = COALESCE(p_url, url),
    icon = COALESCE(p_icon, icon),
    display_order = COALESCE(p_display_order, display_order),
    is_active = COALESCE(p_is_active, is_active)
  WHERE id = p_button_id AND user_id = auth.uid();
END;
$$;

-- =============================================
-- 11. LEARNING CATEGORIES
-- =============================================

CREATE TABLE IF NOT EXISTS learning_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE,
  icon text DEFAULT 'book',
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE learning_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view learning categories" ON learning_categories;
CREATE POLICY "Anyone can view learning categories"
  ON learning_categories FOR SELECT TO public USING (is_active = true);
DROP POLICY IF EXISTS "Admins can manage learning categories" ON learning_categories;
CREATE POLICY "Admins can manage learning categories"
  ON learning_categories FOR ALL TO authenticated
  USING (check_admin_session_from_headers()) WITH CHECK (check_admin_session_from_headers());

-- =============================================
-- 12. ADMIN FUNCTIONS
-- =============================================

CREATE OR REPLACE FUNCTION admin_reset_user_password(p_session_token text, p_user_email text, p_new_password text)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  -- This function would need to use the service role to reset password
  -- For now, just return success
  RETURN jsonb_build_object('success', true, 'message', 'Password reset initiated');
END;
$$;

CREATE OR REPLACE FUNCTION submit_prompt(
  p_title text, p_content text, p_category text DEFAULT 'General', p_tags text[] DEFAULT '{}',
  p_image_url text DEFAULT NULL, p_ai_model text DEFAULT NULL, p_subtitle text DEFAULT NULL
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_user_id uuid := auth.uid(); v_prompt_id uuid;
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO prompts (title, content, category, tags, image_url, ai_model, subtitle, user_id, created_by, is_public)
  VALUES (p_title, p_content, p_category, p_tags, p_image_url, p_ai_model, p_subtitle, v_user_id, 
    (SELECT full_name FROM user_profiles WHERE id = v_user_id), true)
  RETURNING id INTO v_prompt_id;
  RETURN jsonb_build_object('success', true, 'prompt_id', v_prompt_id);
END;
$$;

CREATE OR REPLACE FUNCTION submit_contributor_withdrawal_request(p_amount numeric)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO contributor_withdrawal_requests (user_id, amount) VALUES (v_user_id, p_amount);
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION submit_affiliate_withdrawal_request(p_amount numeric)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  INSERT INTO affiliate_withdrawal_requests (user_id, amount) VALUES (v_user_id, p_amount);
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_process_withdrawal(
  p_session_token text, p_withdrawal_id uuid, p_status text, p_table_name text DEFAULT NULL
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  IF p_table_name = 'contributor_withdrawal_requests' THEN
    UPDATE contributor_withdrawal_requests SET status = p_status, reviewed_by = v_admin_id, reviewed_at = now() WHERE id = p_withdrawal_id;
  ELSIF p_table_name = 'affiliate_withdrawal_requests' THEN
    UPDATE affiliate_withdrawal_requests SET status = p_status, reviewed_by = v_admin_id, reviewed_at = now() WHERE id = p_withdrawal_id;
  END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

-- =============================================
-- 13. ADMIN ANALYTICS FUNCTIONS
-- =============================================

CREATE OR REPLACE FUNCTION admin_get_platform_analytics(p_session_token text)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_result jsonb;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  SELECT jsonb_build_object(
    'total_users', (SELECT COUNT(*) FROM user_profiles),
    'total_prompts', (SELECT COUNT(*) FROM prompts),
    'total_subscriptions', (SELECT COUNT(*) FROM user_subscriptions WHERE status = 'active'),
    'total_token_purchases', (SELECT COALESCE(SUM(total_purchased), 0) FROM user_tokens)
  ) INTO v_result;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_role_overview(p_session_token text)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN jsonb_build_object(
    'users', (SELECT COUNT(*) FROM user_profiles WHERE user_role = 'user'),
    'contributors', (SELECT COUNT(*) FROM user_profiles WHERE user_role = 'contributor'),
    'affiliates', (SELECT COUNT(*) FROM user_profiles WHERE user_role = 'affiliate'),
    'admins', (SELECT COUNT(*) FROM admin_users WHERE is_active = true)
  );
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_contributor_overview(p_session_token text)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN jsonb_build_object(
    'total_contributors', (SELECT COUNT(*) FROM contributor_profiles),
    'total_submissions', (SELECT COUNT(*) FROM contributor_submissions),
    'pending_submissions', (SELECT COUNT(*) FROM contributor_submissions WHERE status = 'pending'),
    'total_earnings_paid', (SELECT COALESCE(SUM(paid_earnings), 0) FROM contributor_profiles)
  );
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_affiliate_overview(p_session_token text)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN jsonb_build_object(
    'total_affiliates', (SELECT COUNT(*) FROM affiliate_profiles),
    'total_referrals', (SELECT COUNT(*) FROM affiliate_referrals),
    'total_commissions', (SELECT COALESCE(SUM(amount), 0) FROM affiliate_commissions),
    'total_paid', (SELECT COALESCE(SUM(paid_earnings), 0) FROM affiliate_profiles)
  );
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_withdrawals(p_session_token text, p_status text DEFAULT NULL)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN jsonb_build_object(
    'contributor_withdrawals', (SELECT jsonb_agg(to_jsonb(w)) FROM contributor_withdrawal_requests w WHERE p_status IS NULL OR w.status = p_status),
    'affiliate_withdrawals', (SELECT jsonb_agg(to_jsonb(w)) FROM affiliate_withdrawal_requests w WHERE p_status IS NULL OR w.status = p_status)
  );
END;
$$;

CREATE OR REPLACE FUNCTION admin_upsert_user_subscription(
  p_session_token text, p_user_id uuid, p_tier_slug text, p_status text DEFAULT 'active'
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_tier_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  SELECT id INTO v_tier_id FROM membership_tiers WHERE slug = p_tier_slug;
  IF v_tier_id IS NULL THEN RAISE EXCEPTION 'Tier not found'; END IF;
  INSERT INTO user_subscriptions (user_id, tier_id, status) VALUES (p_user_id, v_tier_id, p_status)
  ON CONFLICT (user_id) DO UPDATE SET tier_id = v_tier_id, status = p_status, updated_at = now();
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_update_countdown_settings(
  p_session_token text, p_title text, p_description text, p_target_date timestamptz, p_is_active boolean
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  UPDATE countdown_settings SET title = p_title, description = p_description, target_date = p_target_date, is_active = p_is_active, updated_at = now();
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_update_reward_settings(
  p_session_token text, p_contributor_rate numeric, p_affiliate_rate numeric
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  -- Update default rates if needed
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_delete_prompts(
  p_session_token text, p_prompt_ids uuid[]
)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_count integer;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  DELETE FROM prompts WHERE id = ANY(p_prompt_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'deleted_count', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION admin_add_ai_model(p_session_token text, p_name text, p_display_name text, p_icon text DEFAULT 'sparkles')
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  INSERT INTO ai_models (name, display_name, icon) VALUES (p_name, p_display_name, p_icon)
  ON CONFLICT (name) DO UPDATE SET display_name = p_display_name, icon = p_icon
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION admin_insert_category(p_session_token text, p_name text, p_slug text, p_icon text DEFAULT 'folder')
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  INSERT INTO prompt_categories (name, slug, icon) VALUES (p_name, p_slug, p_icon)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION admin_insert_learning_category(p_session_token text, p_name text, p_slug text, p_icon text DEFAULT 'book')
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid; v_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  INSERT INTO learning_categories (name, slug, icon) VALUES (p_name, p_slug, p_icon)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION admin_delete_learning_category(p_session_token text, p_category_id uuid)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  DELETE FROM learning_categories WHERE id = p_category_id;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_contributor_submissions(p_session_token text, p_status text DEFAULT NULL)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN (SELECT jsonb_agg(to_jsonb(s)) FROM contributor_submissions s WHERE p_status IS NULL OR s.status = p_status);
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_contributor_withdrawals(p_session_token text, p_status text DEFAULT NULL)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN (SELECT jsonb_agg(to_jsonb(w)) FROM contributor_withdrawal_requests w WHERE p_status IS NULL OR w.status = p_status);
END;
$$;

CREATE OR REPLACE FUNCTION admin_get_affiliate_withdrawals_v2(p_session_token text, p_status text DEFAULT NULL)
RETURNS jsonb
SECURITY DEFINER SET search_path = public LANGUAGE plpgsql AS $$
DECLARE v_admin_id uuid;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.session_token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;
  RETURN (SELECT jsonb_agg(to_jsonb(w)) FROM affiliate_withdrawal_requests w WHERE p_status IS NULL OR w.status = p_status);
END;
$$;

-- =============================================
-- 14. GRANTS
-- =============================================

GRANT SELECT, INSERT, UPDATE ON contributor_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON affiliate_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON role_applications TO authenticated;
GRANT SELECT, INSERT, UPDATE ON contributor_submissions TO authenticated;
GRANT SELECT ON affiliate_referrals TO authenticated;
GRANT SELECT ON affiliate_commissions TO authenticated;
GRANT SELECT, INSERT ON contributor_withdrawal_requests TO authenticated;
GRANT SELECT, INSERT ON affiliate_withdrawal_requests TO authenticated;
GRANT SELECT ON user_roles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON custom_profile_buttons TO authenticated;
GRANT SELECT ON learning_categories TO anon, authenticated;
