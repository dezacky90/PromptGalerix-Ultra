/*
  # Contributor earnings: pay per copy (replaces fixed RM1–RM100 per prompt)

  1. Model
    - Contributors earn for every copy of their published prompts.
    - Default rate: RM10 per 1,000 copies (RM0.01 per copy), stored in
      site_settings.contributor_rate_per_1000_copies so admin can change it.

  2. Fair counting (anti-abuse)
    - Only signed-in users count; guests still increase copy_count but earn nothing.
    - A contributor copying their own prompt does not earn.
    - Each user earns the contributor at most once per prompt
      (contributor_copy_events has a unique (prompt_id, user_id) key).

  3. Changes
    - New column site_settings.contributor_rate_per_1000_copies (default 10.00)
    - New columns prompts.contributor_paid_copies, prompts.contributor_earnings
    - New column contributor_profiles.paid_copies
    - Earnings columns widened to numeric(12,4) so small per-copy amounts stay exact
    - New table contributor_copy_events (RLS: contributors read their own)
    - increment_copy_count(prompt_id) now credits the contributor
    - admin_review_submission no longer adds a fixed amount on approval

  4. Notes
    - Earnings already credited under the old model are kept as they are.
    - Signature of increment_copy_count and admin_review_submission is unchanged,
      so the app keeps working without code changes elsewhere.
*/

-- 1. Settings
ALTER TABLE site_settings
  ADD COLUMN IF NOT EXISTS contributor_rate_per_1000_copies numeric(10,2) NOT NULL DEFAULT 10.00;

-- 2. Tracking columns
ALTER TABLE prompts
  ADD COLUMN IF NOT EXISTS contributor_paid_copies integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS contributor_earnings numeric(12,4) NOT NULL DEFAULT 0;

ALTER TABLE contributor_profiles
  ADD COLUMN IF NOT EXISTS paid_copies integer NOT NULL DEFAULT 0;

ALTER TABLE contributor_profiles
  ALTER COLUMN total_earnings TYPE numeric(12,4),
  ALTER COLUMN pending_earnings TYPE numeric(12,4),
  ALTER COLUMN paid_earnings TYPE numeric(12,4);

-- 3. One paid copy per user per prompt
CREATE TABLE IF NOT EXISTS contributor_copy_events (
  prompt_id uuid NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contributor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(12,4) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (prompt_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_contributor_copy_events_contributor ON contributor_copy_events(contributor_id, created_at DESC);

ALTER TABLE contributor_copy_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Contributors can view copy events for their prompts" ON contributor_copy_events;
CREATE POLICY "Contributors can view copy events for their prompts"
  ON contributor_copy_events
  FOR SELECT
  TO authenticated
  USING (contributor_id = auth.uid());

-- 4. Copy counter that also pays the contributor
CREATE OR REPLACE FUNCTION increment_copy_count(prompt_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_created_by text;
  v_viewer uuid := auth.uid();
  v_rate numeric;
  v_amount numeric(12,4);
  v_inserted integer;
BEGIN
  UPDATE prompts
  SET copy_count = COALESCE(copy_count, 0) + 1
  WHERE id = increment_copy_count.prompt_id
  RETURNING user_id, created_by INTO v_owner, v_created_by;

  -- Only contributor prompts, signed-in viewers, and not the owner
  IF v_owner IS NULL
     OR v_created_by IS DISTINCT FROM 'Contributor'
     OR v_viewer IS NULL
     OR v_viewer = v_owner THEN
    RETURN;
  END IF;

  SELECT COALESCE(MAX(contributor_rate_per_1000_copies), 10.00) INTO v_rate FROM site_settings;
  v_amount := ROUND(v_rate / 1000.0, 4);
  IF v_amount <= 0 THEN
    RETURN;
  END IF;

  INSERT INTO contributor_copy_events (prompt_id, user_id, contributor_id, amount)
  VALUES (increment_copy_count.prompt_id, v_viewer, v_owner, v_amount)
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted = 0 THEN
    RETURN; -- this user already earned the contributor for this prompt
  END IF;

  UPDATE prompts
  SET contributor_paid_copies = contributor_paid_copies + 1,
      contributor_earnings = contributor_earnings + v_amount
  WHERE id = increment_copy_count.prompt_id;

  INSERT INTO contributor_profiles (user_id) VALUES (v_owner)
  ON CONFLICT (user_id) DO NOTHING;

  UPDATE contributor_profiles
  SET paid_copies = paid_copies + 1,
      total_earnings = COALESCE(total_earnings, 0) + v_amount,
      pending_earnings = COALESCE(pending_earnings, 0) + v_amount
  WHERE user_id = v_owner;
END;
$$;

GRANT EXECUTE ON FUNCTION increment_copy_count(uuid) TO anon, authenticated;

-- 5. Approving a submission publishes it; earnings now come from copies
CREATE OR REPLACE FUNCTION admin_review_submission(
  p_submission_id UUID,
  p_status TEXT,
  p_admin_feedback TEXT DEFAULT NULL,
  p_session_token TEXT DEFAULT NULL,
  p_earning_amount DECIMAL DEFAULT 0.00
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id UUID;
  v_submission contributor_submissions%ROWTYPE;
BEGIN
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > NOW()
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  IF p_status NOT IN ('approved', 'rejected', 'published') THEN
    RETURN json_build_object('success', false, 'error', 'Invalid status. Must be approved, rejected, or published');
  END IF;

  SELECT * INTO v_submission FROM contributor_submissions WHERE id = p_submission_id;
  IF v_submission.id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Submission not found');
  END IF;

  UPDATE contributor_submissions
  SET status = p_status,
      admin_notes = p_admin_feedback,
      reviewed_by = v_admin_id,
      reviewed_at = NOW(),
      earning_amount = 0,
      admin_reviewed = true,
      payment_status = 'pending'
  WHERE id = p_submission_id;

  -- Publish to the gallery once (re-reviewing does not create duplicates)
  IF p_status IN ('approved', 'published') AND v_submission.status NOT IN ('approved', 'published') THEN
    INSERT INTO prompts (title, content, category, tags, image_url, created_by, user_id, is_public, is_locked)
    VALUES (
      v_submission.title,
      v_submission.prompt_text,
      v_submission.category,
      v_submission.tags,
      v_submission.image_url,
      'Contributor',
      v_submission.contributor_id,
      true,
      false
    );
  END IF;

  RETURN json_build_object('success', true, 'message', 'Submission reviewed successfully');
END;
$$;
