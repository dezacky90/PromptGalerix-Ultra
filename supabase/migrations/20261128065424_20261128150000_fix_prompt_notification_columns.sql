/*
# Fix prompt notification trigger column mismatch

1. Purpose
- Fixes admin prompt publishing failures caused by prompt notification triggers inserting into the removed `notifications.related_id` column.
- Keeps prompt creation and prompt updates working while preserving the existing notification feature.

2. Modified Database Objects
- `notify_users_new_prompt()` trigger function.
  - Uses the live `notifications` columns: `user_id`, `type`, `title`, `message`, `link_url`, `is_read`, and `created_at`.
  - Links each notification to the published prompt through `/prompt/<prompt-id>` in `link_url`.
- `notify_users_prompt_update()` trigger function.
  - Uses the same live notification columns and prompt link format.

3. Data Safety
- No tables, columns, or existing notification rows are removed or changed.
- Existing prompt triggers remain attached to the `prompts` table.
- Existing notifications continue to be readable; new prompt notifications use the available link column.

4. Security
- Retains `SECURITY DEFINER` and the fixed `public` search path from the existing trigger functions.
- Does not change row-level security policies or grants.

5. Compatibility
- The migration is safe to re-run because it replaces the two existing trigger functions only.
*/

CREATE OR REPLACE FUNCTION public.notify_users_new_prompt()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, link_url, is_read, created_at)
  SELECT
    id,
    'new_prompt',
    'New Prompt Available!',
    'A new prompt "' || NEW.title || '" has been added to the gallery. Check it out!',
    '/prompt/' || NEW.id::text,
    false,
    now()
  FROM auth.users;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_users_prompt_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.title IS DISTINCT FROM NEW.title OR OLD.content IS DISTINCT FROM NEW.content THEN
    INSERT INTO public.notifications (user_id, type, title, message, link_url, is_read, created_at)
    SELECT
      id,
      'new_prompt',
      'Prompt Updated!',
      'The prompt "' || NEW.title || '" has been updated with new content.',
      '/prompt/' || NEW.id::text,
      false,
      now()
    FROM auth.users;
  END IF;

  RETURN NEW;
END;
$function$;
