/*
# Allow custom admin-session deactivation RPCs

## Purpose
The admin area uses its own `admin_sessions` token system rather than a
Supabase Auth session. Therefore browser RPC calls run as the `anon` database
role. The deactivation functions already validate the supplied admin session
token inside the function; this migration only makes those RPC endpoints
callable by the browser.

## Security
- Grant EXECUTE on the category and AI model deactivation functions to `anon`
  and `authenticated` so the admin UI can call them.
- Authorization is still enforced inside each SECURITY DEFINER function by
  checking `admin_sessions.token`, expiry, and `admin_users.is_active`.
- No table permissions, rows, or columns are changed.
*/

GRANT EXECUTE ON FUNCTION public.admin_deactivate_category(text, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_deactivate_ai_model(text, uuid) TO anon, authenticated;
