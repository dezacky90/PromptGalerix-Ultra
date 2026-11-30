/*
# Allow AI model creation through the custom admin session

## Purpose
The admin editor uses the custom `admin_sessions` token system, so its RPC
request runs as the `anon` database role. The corrected model creation
function validates the admin token internally, but the anon role must be able
to reach the function first.

## Security
- Grant EXECUTE on `admin_add_ai_model` to `anon` and `authenticated`.
- The function remains SECURITY DEFINER and checks the active, non-expired
  admin session token before writing.
- No table permissions, rows, or columns are changed.
*/

GRANT EXECUTE ON FUNCTION public.admin_add_ai_model(text, text, text, text) TO anon, authenticated;
