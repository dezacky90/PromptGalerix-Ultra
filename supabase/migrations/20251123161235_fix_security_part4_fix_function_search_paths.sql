/*
  # Security Fix Part 4: Fix Function Search Paths

  ## Problem
  Several functions have role-mutable search_path, which is a security risk.
  Functions with SECURITY DEFINER should have an immutable search_path.

  ## Functions Affected
  1. log_content_lock_activity
  2. is_admin
  3. log_content_changes
  4. update_events_updated_at

  ## Solution
  Add explicit `SET search_path = public` to all SECURITY DEFINER functions.

  ## Security Impact
  - Prevents search_path hijacking attacks
  - Ensures functions always reference the correct schema
  - Required security best practice for SECURITY DEFINER functions
*/

-- Fix log_content_lock_activity function
CREATE OR REPLACE FUNCTION public.log_content_lock_activity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.is_locked IS DISTINCT FROM NEW.is_locked) THEN
    INSERT INTO content_lock_history (
      content_type,
      content_id,
      action,
      locked_by,
      reason
    ) VALUES (
      TG_TABLE_NAME,
      NEW.id,
      CASE WHEN NEW.is_locked THEN 'locked' ELSE 'unlocked' END,
      NEW.locked_by,
      NEW.lock_reason
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Fix is_admin function
CREATE OR REPLACE FUNCTION public.is_admin(session_token text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  session_valid boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_sessions.session_token = is_admin.session_token
    AND expires_at > now()
  ) INTO session_valid;
  
  RETURN session_valid;
END;
$$;

-- Fix log_content_changes function
CREATE OR REPLACE FUNCTION public.log_content_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'UPDATE') THEN
    INSERT INTO content_edit_history (
      content_type,
      content_id,
      admin_id,
      changes,
      action
    ) VALUES (
      TG_TABLE_NAME,
      NEW.id,
      NEW.locked_by,
      jsonb_build_object(
        'old', to_jsonb(OLD),
        'new', to_jsonb(NEW)
      ),
      'update'
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Fix update_events_updated_at function
CREATE OR REPLACE FUNCTION public.update_events_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;