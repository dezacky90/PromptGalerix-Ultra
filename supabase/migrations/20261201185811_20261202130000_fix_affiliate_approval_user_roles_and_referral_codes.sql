/*
# Fix affiliate approval: user_roles backfill + referral code generation

1. Problem
- When an admin approves an affiliate application, `user_profiles.user_role`
  is set to 'affiliate' and `affiliate_profiles` is created, but NO row is
  inserted into `user_roles`. The affiliate program page treats `user_roles`
  as the source of truth, so approved affiliates still see the "Sedang disemak"
  (under review) card instead of their dashboard.
- `user_profiles.referral_code` is NULL for existing users (no generator
  trigger), so the referral link renders empty.

2. Changes
- `admin_review_application(text, uuid, text, text)` is recreated (same
  signature and `DEFAULT NULL` on the notes parameter) so that approving an
  application ALSO inserts an active row in `user_roles (user_id, role,
  is_active=true, assigned_by=admin)` via `INSERT ... ON CONFLICT DO NOTHING`.
  Contributor and affiliate profile creation branches are preserved.
- New SECURITY DEFINER function `ensure_affiliate_role_row()`: backfills a
  missing active `user_roles` row for the CURRENT user when their
  `user_profiles.user_role` is 'affiliate'. Granted to `authenticated`, so all
  previously-approved affiliates self-heal on next page visit.
- New trigger function `generate_referral_code()`: assigns a unique
  8-character referral code on INSERT into `user_profiles` when none given.
- Backfill: every `user_profiles` row with NULL referral_code gets a unique
  code, so every user (including approved affiliates) has a working link.
- One-time backfill of `user_roles` rows for existing profiles whose
  `user_role` is already 'affiliate' or 'contributor' but lack one.

3. Security
- `ensure_affiliate_role_row` is SECURITY DEFINER, `SET search_path = public`,
  derives the actor from `auth.uid()` (never a parameter), touches only the
  caller's own rows, EXECUTE revoked from PUBLIC/anon and granted to
  `authenticated`.
- `generate_referral_code` is a trigger function; EXECUTE revoked from
  PUBLIC/anon.
- No RLS changes; nothing is deleted; all statements idempotent and safe to
  re-run. No top-level transaction control.
*/

-- ---------------------------------------------------------------------------
-- 1) admin_review_application: also record the role on approval
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS admin_review_application(text, uuid, text, text);

CREATE FUNCTION admin_review_application(
  p_session_token text,
  p_application_id uuid,
  p_status text,
  p_review_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_admin_id uuid;
  v_user_id uuid;
  v_role text;
BEGIN
  SELECT au.id INTO v_admin_id FROM admin_sessions s JOIN admin_users au ON au.id = s.admin_id
  WHERE s.token = p_session_token AND s.expires_at > now() AND au.is_active = true;
  IF v_admin_id IS NULL THEN RAISE EXCEPTION 'Invalid admin session'; END IF;

  SELECT user_id, requested_role INTO v_user_id, v_role FROM role_applications WHERE id = p_application_id;
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Application not found'; END IF;

  UPDATE role_applications SET application_status = p_status, reviewed_by = v_admin_id, reviewed_at = now(), review_notes = p_review_notes WHERE id = p_application_id;

  IF p_status = 'approved' THEN
    UPDATE user_profiles SET user_role = v_role, role_assigned_at = now(), role_assigned_by = v_admin_id WHERE id = v_user_id;

    -- Record the role so pages reading user_roles see the approval too
    INSERT INTO user_roles (user_id, role, is_active, assigned_by)
    VALUES (v_user_id, v_role, true, v_admin_id)
    ON CONFLICT DO NOTHING;

    IF v_role = 'contributor' THEN INSERT INTO contributor_profiles (user_id) VALUES (v_user_id) ON CONFLICT DO NOTHING; END IF;
    IF v_role = 'affiliate' THEN INSERT INTO affiliate_profiles (user_id) VALUES (v_user_id) ON CONFLICT DO NOTHING; END IF;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ---------------------------------------------------------------------------
-- 2) Self-heal for already-approved affiliates (and contributors)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ensure_affiliate_role_row()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT user_role INTO v_role FROM user_profiles WHERE id = auth.uid();

  IF v_role IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No profile');
  END IF;

  IF v_role IN ('affiliate', 'contributor') THEN
    INSERT INTO user_roles (user_id, role, is_active)
    VALUES (auth.uid(), v_role, true)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION ensure_affiliate_role_row() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ensure_affiliate_role_row() TO authenticated;

-- One-time backfill for existing approved roles
INSERT INTO user_roles (user_id, role, is_active)
SELECT up.id, up.user_role, true
FROM user_profiles up
WHERE up.user_role IN ('affiliate', 'contributor')
  AND NOT EXISTS (
    SELECT 1 FROM user_roles ur
    WHERE ur.user_id = up.id AND ur.role = up.user_role AND ur.is_active = true
  );

-- ---------------------------------------------------------------------------
-- 3) Referral code: trigger + backfill for every user with NULL code
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION generate_referral_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_code text;
BEGIN
  IF NEW.referral_code IS NOT NULL THEN
    RETURN NEW;
  END IF;

  LOOP
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    BEGIN
      NEW.referral_code := v_code;
      RETURN NEW;
    EXCEPTION WHEN unique_violation THEN
      NULL;
    END;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION generate_referral_code() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_generate_referral_code ON user_profiles;

CREATE TRIGGER trg_generate_referral_code
BEFORE INSERT ON user_profiles
FOR EACH ROW
WHEN (NEW.referral_code IS NULL)
EXECUTE FUNCTION generate_referral_code();

-- Backfill existing users with NULL referral_code (unique index enforced)
DO $$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN
    SELECT id FROM user_profiles WHERE referral_code IS NULL
  LOOP
    LOOP
      BEGIN
        UPDATE user_profiles
        SET referral_code = upper(substr(md5(random()::text || clock_timestamp()::text || v_row.id::text), 1, 8))
        WHERE id = v_row.id
          AND referral_code IS NULL;
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        NULL;
      END;
    END LOOP;
  END LOOP;
END;
$$;
