-- Create Contributor Submissions Table for prompt submissions

-- Create contributor_submissions table
CREATE TABLE IF NOT EXISTS contributor_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contributor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  prompt_text text NOT NULL,
  image_url text,
  tags text[] DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'published')),
  admin_notes text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  earnings_amount numeric(10,2) DEFAULT 5.00,
  views_count integer DEFAULT 0,
  copies_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE contributor_submissions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for contributor_submissions
CREATE POLICY "Contributors can view own submissions"
  ON contributor_submissions FOR SELECT
  TO authenticated
  USING (auth.uid() = contributor_id);

CREATE POLICY "Contributors can create submissions"
  ON contributor_submissions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = contributor_id);

CREATE POLICY "Contributors can update own pending submissions"
  ON contributor_submissions FOR UPDATE
  TO authenticated
  USING (auth.uid() = contributor_id AND status = 'pending')
  WITH CHECK (auth.uid() = contributor_id AND status = 'pending');

CREATE POLICY "Admins can view all submissions"
  ON contributor_submissions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Admins can update all submissions"
  ON contributor_submissions FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

CREATE POLICY "Public can view published submissions"
  ON contributor_submissions FOR SELECT
  USING (status = 'published');

-- Function to apply for contributor role
CREATE OR REPLACE FUNCTION apply_for_contributor_role(
  p_bio text,
  p_portfolio_url text DEFAULT NULL,
  p_specialization text[] DEFAULT '{}',
  p_social_links jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_application_id uuid;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Check if already has pending or approved application
  IF EXISTS (
    SELECT 1 FROM role_applications
    WHERE user_id = v_user_id
    AND role_type = 'contributor'
    AND status IN ('pending', 'approved')
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You already have a pending or approved application');
  END IF;

  -- Create application
  INSERT INTO role_applications (
    user_id,
    role_type,
    application_data,
    status
  ) VALUES (
    v_user_id,
    'contributor',
    jsonb_build_object(
      'bio', p_bio,
      'portfolio_url', p_portfolio_url,
      'specialization', p_specialization,
      'social_links', p_social_links
    ),
    'pending'
  )
  RETURNING id INTO v_application_id;

  RETURN jsonb_build_object(
    'success', true,
    'application_id', v_application_id,
    'message', 'Application submitted successfully'
  );
END;
$$;

-- Function to submit prompt
CREATE OR REPLACE FUNCTION submit_prompt(
  p_title text,
  p_description text,
  p_category text,
  p_prompt_text text,
  p_image_url text DEFAULT NULL,
  p_tags text[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_submission_id uuid;
  v_has_contributor_role boolean;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Check if user has contributor role
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = v_user_id
    AND role = 'contributor'
    AND is_active = true
  ) INTO v_has_contributor_role;

  IF NOT v_has_contributor_role THEN
    RETURN jsonb_build_object('success', false, 'error', 'You must be an approved contributor to submit prompts');
  END IF;

  -- Create submission
  INSERT INTO contributor_submissions (
    contributor_id,
    title,
    description,
    category,
    prompt_text,
    image_url,
    tags,
    status
  ) VALUES (
    v_user_id,
    p_title,
    p_description,
    p_category,
    p_prompt_text,
    p_image_url,
    p_tags,
    'pending'
  )
  RETURNING id INTO v_submission_id;

  -- Update contributor profile stats
  UPDATE contributor_profiles
  SET 
    total_submissions = total_submissions + 1,
    pending_submissions = pending_submissions + 1,
    updated_at = now()
  WHERE user_id = v_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'submission_id', v_submission_id,
    'message', 'Prompt submitted successfully'
  );
END;
$$;

-- Function for admin to review submission
CREATE OR REPLACE FUNCTION admin_review_submission(
  p_submission_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_earnings_amount numeric DEFAULT 5.00
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_submission contributor_submissions%ROWTYPE;
  v_old_status text;
BEGIN
  v_admin_id := auth.uid();
  
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_id = v_admin_id
    AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin authentication required');
  END IF;

  -- Get submission
  SELECT * INTO v_submission
  FROM contributor_submissions
  WHERE id = p_submission_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission not found');
  END IF;

  v_old_status := v_submission.status;

  -- Update submission
  UPDATE contributor_submissions
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    earnings_amount = p_earnings_amount,
    updated_at = now()
  WHERE id = p_submission_id;

  -- Update contributor profile stats
  IF p_status = 'approved' AND v_old_status = 'pending' THEN
    UPDATE contributor_profiles
    SET 
      pending_submissions = pending_submissions - 1,
      approved_submissions = approved_submissions + 1,
      updated_at = now()
    WHERE user_id = v_submission.contributor_id;
  ELSIF p_status = 'rejected' AND v_old_status = 'pending' THEN
    UPDATE contributor_profiles
    SET 
      pending_submissions = pending_submissions - 1,
      rejected_submissions = rejected_submissions + 1,
      updated_at = now()
    WHERE user_id = v_submission.contributor_id;
  ELSIF p_status = 'published' AND v_old_status = 'approved' THEN
    -- Add to main prompts table
    INSERT INTO prompts (
      title,
      description,
      category,
      prompt_text,
      image_url,
      tags,
      user_id,
      is_premium,
      created_at
    ) VALUES (
      v_submission.title,
      v_submission.description,
      v_submission.category,
      v_submission.prompt_text,
      v_submission.image_url,
      v_submission.tags,
      v_submission.contributor_id,
      false,
      now()
    );

    -- Add earnings to contributor
    UPDATE contributor_profiles
    SET 
      pending_earnings = pending_earnings + p_earnings_amount,
      updated_at = now()
    WHERE user_id = v_submission.contributor_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Submission reviewed successfully'
  );
END;
$$;

-- Function for admin to review role application
CREATE OR REPLACE FUNCTION admin_review_application(
  p_application_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_application role_applications%ROWTYPE;
BEGIN
  v_admin_id := auth.uid();
  
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_id = v_admin_id
    AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin authentication required');
  END IF;

  -- Get application
  SELECT * INTO v_application
  FROM role_applications
  WHERE id = p_application_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Application not found');
  END IF;

  -- Update application
  UPDATE role_applications
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    reviewed_by = v_admin_id,
    reviewed_at = now(),
    updated_at = now()
  WHERE id = p_application_id;

  -- If approved, grant role and create profile
  IF p_status = 'approved' THEN
    -- Add role
    INSERT INTO user_roles (user_id, role, is_active)
    VALUES (v_application.user_id, v_application.role_type, true)
    ON CONFLICT (user_id, role) DO UPDATE
    SET is_active = true, updated_at = now();

    -- Create contributor profile if doesn't exist
    IF v_application.role_type = 'contributor' THEN
      INSERT INTO contributor_profiles (
        user_id,
        bio,
        portfolio_url,
        specialization,
        social_links,
        is_active
      ) VALUES (
        v_application.user_id,
        v_application.application_data->>'bio',
        v_application.application_data->>'portfolio_url',
        COALESCE((SELECT array_agg(value::text) FROM jsonb_array_elements_text(v_application.application_data->'specialization')), '{}'),
        COALESCE(v_application.application_data->'social_links', '{}'::jsonb),
        true
      )
      ON CONFLICT (user_id) DO UPDATE
      SET 
        bio = EXCLUDED.bio,
        portfolio_url = EXCLUDED.portfolio_url,
        specialization = EXCLUDED.specialization,
        social_links = EXCLUDED.social_links,
        is_active = true,
        updated_at = now();
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Application reviewed successfully'
  );
END;
$$;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_contributor_submissions_contributor_id ON contributor_submissions(contributor_id);
CREATE INDEX IF NOT EXISTS idx_contributor_submissions_status ON contributor_submissions(status);
CREATE INDEX IF NOT EXISTS idx_contributor_submissions_created_at ON contributor_submissions(created_at DESC);

-- Add updated_at triggers
CREATE OR REPLACE FUNCTION update_contributor_submissions_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER contributor_submissions_updated_at
  BEFORE UPDATE ON contributor_submissions
  FOR EACH ROW
  EXECUTE FUNCTION update_contributor_submissions_updated_at();
