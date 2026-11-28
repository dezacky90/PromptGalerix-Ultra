/*
  # Admin: role overview for the Peranan page

  Admins sign in with an admin session token, not Supabase Auth, so RLS hides
  user_profiles and role_applications from the browser and the page showed 0.
  This SECURITY DEFINER function checks the admin session first, then returns:

    - users: id, email, full_name, user_role, role_assigned_at, created_at
    - applications: pending role applications with applicant name and email,
      justification, experience and portfolio link
*/

CREATE OR REPLACE FUNCTION admin_get_role_overview(p_session_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions WHERE token = p_session_token AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired admin session');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'users', (
      SELECT COALESCE(jsonb_agg(u ORDER BY u.created_at DESC), '[]'::jsonb) FROM (
        SELECT id, email, full_name, COALESCE(user_role, 'user') AS user_role, role_assigned_at, created_at
        FROM user_profiles
      ) u
    ),
    'applications', (
      SELECT COALESCE(jsonb_agg(a ORDER BY a.created_at DESC), '[]'::jsonb) FROM (
        SELECT ra.id, ra.user_id, ra.requested_role, ra.application_status, ra.justification,
               ra.experience, ra.portfolio_url, ra.created_at,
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

GRANT EXECUTE ON FUNCTION admin_get_role_overview(text) TO anon, authenticated;
