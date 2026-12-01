/*
# Fix admin role applications overview

1. Purpose
   - Fixes the Peranan admin page so pending Contributor and Affiliate
     applications are visible for review.
   - The previous live function returned only numeric counts, while the page
     expects `users` and `applications` arrays. That made the page fall back to
     browser table reads, which are blocked by row-level security for the
     custom admin-session login.

2. Returned data
   - `users`: user profile, role, role assignment date and account creation date.
   - `applications`: pending role applications with requested role, reason,
     experience, portfolio URL, applicant name and applicant email.
   - `success`: true when the admin session is valid.

3. Security
   - SECURITY DEFINER with `SET search_path = public` so the custom admin
     session can safely read protected tables.
   - Requires a non-expired token from `admin_sessions` before returning any
     data.
   - Removes the default public EXECUTE privilege and grants RPC execution to
     anon and authenticated roles only; the token validation remains mandatory
     inside the function.
*/

CREATE OR REPLACE FUNCTION public.admin_get_role_overview(p_session_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM admin_sessions
    WHERE token = p_session_token
      AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid or expired admin session'
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'users', (
      SELECT COALESCE(jsonb_agg(u ORDER BY u.created_at DESC), '[]'::jsonb)
      FROM (
        SELECT
          id,
          email,
          full_name,
          COALESCE(user_role, 'user') AS user_role,
          role_assigned_at,
          created_at
        FROM user_profiles
      ) u
    ),
    'applications', (
      SELECT COALESCE(jsonb_agg(a ORDER BY a.created_at DESC), '[]'::jsonb)
      FROM (
        SELECT
          ra.id,
          ra.user_id,
          ra.requested_role,
          ra.application_status,
          ra.justification,
          ra.experience,
          ra.portfolio_url,
          ra.created_at,
          COALESCE(up.email, '—') AS user_email,
          COALESCE(up.full_name, 'Tanpa nama') AS user_name
        FROM role_applications ra
        LEFT JOIN user_profiles up ON up.id = ra.user_id
        WHERE ra.application_status = 'pending'
      ) a
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_role_overview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_get_role_overview(text) TO anon, authenticated;
