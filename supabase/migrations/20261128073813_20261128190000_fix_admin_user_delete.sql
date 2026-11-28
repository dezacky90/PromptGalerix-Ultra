/*
# Fix secure admin user deletion

1. Purpose
- Replace the old user deletion function so the Pengguna admin page can delete a selected user reliably.
- Require the active custom admin session token when an administrator deletes another user.
- Preserve self-service account deletion for the currently signed-in user.

2. Data affected
- Removes the selected user's learning progress, notifications, analytics, profile, and authentication account.
- Existing foreign-key cascades continue to remove other user-owned records where configured.
- No unrelated users or admin accounts are removed.

3. Security
- The function runs as `SECURITY DEFINER` with a fixed `public` search path.
- Deleting another user requires a non-expired, active token belonging to an active admin account.
- A signed-in user may delete only the account identified by `auth.uid()`.
- Anonymous and authenticated clients may reach the RPC only when one of those checks succeeds.

4. Important notes
- The operation remains permanent because the admin interface explicitly asks for confirmation.
- The database performs the complete operation as one function call, so a failure prevents a partial successful response.
*/

CREATE OR REPLACE FUNCTION public.delete_user_completely(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_token text;
  v_is_admin boolean := false;
  v_is_self boolean := false;
BEGIN
  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Invalid user';
  END IF;

  v_admin_token := nullif(current_setting('request.headers', true)::json ->> 'x-admin-token', '');
  v_is_admin := v_admin_token IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.admin_sessions s
    JOIN public.admin_users a ON a.id = s.admin_id
    WHERE s.token = v_admin_token
      AND s.expires_at > now()
      AND s.is_active = true
      AND a.is_active = true
  );
  v_is_self := auth.uid() IS NOT NULL AND auth.uid() = target_user_id;

  IF NOT v_is_admin AND NOT v_is_self THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = target_user_id) THEN
    RETURN jsonb_build_object('success', false, 'message', 'User not found');
  END IF;

  DELETE FROM public.learning_progress WHERE user_id = target_user_id;
  DELETE FROM public.notifications WHERE user_id = target_user_id;
  DELETE FROM public.user_analytics WHERE user_id = target_user_id;
  DELETE FROM public.user_profiles WHERE id = target_user_id;
  DELETE FROM auth.users WHERE id = target_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'deleted_user_id', target_user_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_user_completely(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_user_completely(uuid) TO anon, authenticated;
