/*
# Lock course and series writes behind a valid admin session

1. Purpose
   Tighten overly permissive write policies on the learning tables so only an
   authenticated admin (proven by a live `x-admin-token` session) can create,
   change, or delete courses and course series. Public read stays unchanged.

2. Affected Tables
   - `learning_content` (courses): INSERT, UPDATE, DELETE.
   - `course_series`: INSERT, UPDATE, DELETE.

3. Changes
   1. Drop the permissive write policies:
      - "Public can insert learning content" (anyone could add courses).
      - "Public can delete learning content" (anyone could delete courses).
      - "Authenticated users can insert series" (any account could add series).
      - "Authenticated users can update series" (any account could edit series).
      - "Authenticated users can delete series" (any account could delete series).
   2. Add `TO anon, authenticated` write policies that require a valid admin
      session token from the request headers via
      `public.is_valid_admin_storage_request()` (already deployed). This works
      with the custom token-based admin login, which does not use Supabase auth.
   3. Keep all existing SELECT policies untouched: published courses and series
      remain publicly readable, and the admin panel keeps full read access.

4. Security Notes
   - `learning_content` already restricts UPDATE to
     `check_admin_session_from_headers()`; the new policies now cover the
     missing INSERT and DELETE paths consistently.
   - The token check is done server-side inside a SECURITY DEFINER helper, so
     the browser never bypasses it by calling the data API directly.
*/

DO $$
BEGIN
  DROP POLICY IF EXISTS "Public can insert learning content" ON learning_content;
  DROP POLICY IF EXISTS "Public can delete learning content" ON learning_content;
  DROP POLICY IF EXISTS "Authenticated users can insert series" ON course_series;
  DROP POLICY IF EXISTS "Authenticated users can update series" ON course_series;
  DROP POLICY IF EXISTS "Authenticated users can delete series" ON course_series;
END $$;

-- Courses: only a live admin session may add, edit, or remove courses.
DROP POLICY IF EXISTS "Admin insert learning content with session" ON learning_content;
CREATE POLICY "Admin insert learning content with session"
ON learning_content FOR INSERT
TO anon, authenticated
WITH CHECK (public.is_valid_admin_storage_request());

DROP POLICY IF EXISTS "Admin delete learning content with session" ON learning_content;
CREATE POLICY "Admin delete learning content with session"
ON learning_content FOR DELETE
TO anon, authenticated
USING (public.is_valid_admin_storage_request());

-- Series: only a live admin session may add, edit, or remove series.
DROP POLICY IF EXISTS "Admin insert course series with session" ON course_series;
CREATE POLICY "Admin insert course series with session"
ON course_series FOR INSERT
TO anon, authenticated
WITH CHECK (public.is_valid_admin_storage_request());

DROP POLICY IF EXISTS "Admin update course series with session" ON course_series;
CREATE POLICY "Admin update course series with session"
ON course_series FOR UPDATE
TO anon, authenticated
USING (public.is_valid_admin_storage_request())
WITH CHECK (public.is_valid_admin_storage_request());

DROP POLICY IF EXISTS "Admin delete course series with session" ON course_series;
CREATE POLICY "Admin delete course series with session"
ON course_series FOR DELETE
TO anon, authenticated
USING (public.is_valid_admin_storage_request());
