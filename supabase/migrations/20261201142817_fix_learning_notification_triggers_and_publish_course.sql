/*
# Fix learning notifications and support course publishing

1. Purpose
   Make course and series creation reliable by removing legacy notification
   trigger definitions that insert into the removed `notifications.related_id`
   column. The current notifications table stores content links in `link_url`.

2. Affected Tables
   - `notifications`: no schema change; existing `link_url` is used correctly.
   - `learning_content`: trigger behavior is corrected and publishing remains
     controlled by its existing `is_published` column.
   - `course_series`: trigger behavior is corrected.

3. Changes
   1. Recreate all four learning notification functions with `link_url`:
      `notify_users_new_learning`, `notify_users_learning_update`,
      `notify_users_new_series`, and `notify_users_series_update`.
   2. Remove the duplicate legacy learning-content triggers so one course save
      creates at most one notification event.
   3. Keep one insert trigger and one update trigger for learning content, plus
      one insert trigger and one update trigger for course series.
   4. Notifications are generated only for published courses or series. A
      draft can be saved safely and will notify users when it is published.
   5. Use `IS DISTINCT FROM` for reliable change detection when fields are NULL.

4. Security
   - Functions remain SECURITY DEFINER with `search_path = public` so the
     notification insert can bypass per-user notification RLS safely.
   - Functions are trigger handlers and are not granted as public RPC APIs.
   - No user data is deleted and no existing notification columns are changed.
*/

CREATE OR REPLACE FUNCTION public.notify_users_new_learning()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.is_published, true) THEN
    INSERT INTO public.notifications (user_id, type, title, message, link_url, is_read, created_at)
    SELECT id, 'learning_update', 'Kursus baharu tersedia',
      'Kursus "' || NEW.title || '" kini tersedia untuk dipelajari.',
      '/learning', false, now()
    FROM auth.users;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_users_learning_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    OLD.title IS DISTINCT FROM NEW.title OR
    OLD.description IS DISTINCT FROM NEW.description OR
    OLD.content IS DISTINCT FROM NEW.content OR
    OLD.video_url IS DISTINCT FROM NEW.video_url OR
    OLD.video_thumbnail_url IS DISTINCT FROM NEW.video_thumbnail_url OR
    OLD.is_published IS DISTINCT FROM NEW.is_published
  ) AND COALESCE(NEW.is_published, true) THEN
    INSERT INTO public.notifications (user_id, type, title, message, link_url, is_read, created_at)
    SELECT id, 'learning_update',
      CASE WHEN OLD.is_published IS DISTINCT FROM NEW.is_published AND NEW.is_published
        THEN 'Kursus kini diterbitkan' ELSE 'Kursus dikemas kini' END,
      'Kursus "' || NEW.title || '" mempunyai kemas kini baharu.',
      '/learning', false, now()
    FROM auth.users;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_users_new_series()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.is_published, false) THEN
    INSERT INTO public.notifications (user_id, type, title, message, link_url, is_read, created_at)
    SELECT id, 'learning_update', 'Siri kursus baharu tersedia',
      'Siri "' || NEW.title || '" kini tersedia untuk diterokai.',
      '/learning', false, now()
    FROM auth.users;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_users_series_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (
    OLD.title IS DISTINCT FROM NEW.title OR
    OLD.description IS DISTINCT FROM NEW.description OR
    OLD.is_published IS DISTINCT FROM NEW.is_published
  ) AND COALESCE(NEW.is_published, false) THEN
    INSERT INTO public.notifications (user_id, type, title, message, link_url, is_read, created_at)
    SELECT id, 'learning_update', 'Siri kursus dikemas kini',
      'Siri "' || NEW.title || '" mempunyai kemas kini baharu.',
      '/learning', false, now()
    FROM auth.users;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_learning_content ON public.learning_content;
DROP TRIGGER IF EXISTS notify_new_learning_content ON public.learning_content;
DROP TRIGGER IF EXISTS notify_update_learning_content ON public.learning_content;
DROP TRIGGER IF EXISTS notify_new_course_series ON public.course_series;
DROP TRIGGER IF EXISTS notify_update_course_series ON public.course_series;

CREATE TRIGGER notify_new_learning_content
AFTER INSERT ON public.learning_content
FOR EACH ROW EXECUTE FUNCTION public.notify_users_new_learning();

CREATE TRIGGER notify_update_learning_content
AFTER UPDATE ON public.learning_content
FOR EACH ROW EXECUTE FUNCTION public.notify_users_learning_update();

CREATE TRIGGER notify_new_course_series
AFTER INSERT ON public.course_series
FOR EACH ROW EXECUTE FUNCTION public.notify_users_new_series();

CREATE TRIGGER notify_update_course_series
AFTER UPDATE ON public.course_series
FOR EACH ROW EXECUTE FUNCTION public.notify_users_series_update();
