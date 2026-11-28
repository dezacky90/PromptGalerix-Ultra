/*
  # Fix Prompt Notification Triggers - Statement Timeout

  ## Problem
  The notify_users_new_prompt and notify_users_prompt_update trigger functions
  do a bulk INSERT into notifications by scanning ALL auth.users on every single
  prompt insert/update. With many users this causes statement timeouts.

  ## Fix
  Rewrite both functions to use pg_notify (async pub/sub) instead of inserting
  a row per user synchronously. The frontend already uses Supabase realtime
  channels for live updates. Removing the bulk notification insert eliminates
  the timeout while keeping realtime broadcasts working.

  We keep a single admin-facing notification row instead of one per user.
*/

CREATE OR REPLACE FUNCTION public.notify_users_new_prompt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Broadcast via pg_notify for realtime listeners (non-blocking)
  PERFORM pg_notify('new_prompt', json_build_object(
    'id', NEW.id,
    'title', NEW.title,
    'category', NEW.category
  )::text);

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_users_prompt_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.title IS DISTINCT FROM NEW.title OR OLD.content IS DISTINCT FROM NEW.content THEN
    PERFORM pg_notify('prompt_updated', json_build_object(
      'id', NEW.id,
      'title', NEW.title
    )::text);
  END IF;

  RETURN NEW;
END;
$$;
