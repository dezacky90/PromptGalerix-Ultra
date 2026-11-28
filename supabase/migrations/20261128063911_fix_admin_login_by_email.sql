/*
# Fix admin login by email

1. Purpose
- Allow the admin sign-in form to authenticate with either the admin username or the registered admin email.
- Keep password verification server-side using the existing password hash.

2. Modified function
- `verify_admin_password(p_username, p_password)` now matches `admin_users.username` or `admin_users.email` without case sensitivity.
- Only active admin accounts can authenticate.

3. Security
- Passwords continue to be checked with `crypt()` against the stored hash.
- The function remains `SECURITY DEFINER` with a fixed search path.
- No password or account data is exposed to the browser.
*/

CREATE OR REPLACE FUNCTION public.verify_admin_password(
  p_username text,
  p_password text
)
RETURNS TABLE(admin_id uuid, username text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  RETURN QUERY
  SELECT au.id, au.username
  FROM admin_users au
  WHERE (lower(au.username) = lower(trim(p_username))
      OR lower(au.email) = lower(trim(p_username)))
    AND au.password_hash = crypt(p_password, au.password_hash)
    AND au.is_active = true;
END;
$$;