/*
# Fix admin course video uploads and preserve video-link support

1. Purpose
- Fixes the course video upload error caused by Storage policies only allowing
  the authenticated Supabase role.
- The admin area uses a separate admin session token, so the Storage policy must
  validate that token directly from the request headers.

2. Modified storage access
- `storage.objects` policies for `learning-videos` and `learning-thumbnails`.
- Public SELECT access remains unchanged so learners can view published media.
- INSERT, UPDATE, and DELETE now allow only requests carrying a valid, unexpired
  token belonging to an active admin in `public.admin_sessions` and `public.admin_users`.
- Both `anon` and `authenticated` roles are listed because the admin browser flow
  uses the anon-key client with the custom admin session header.

3. New function
- `public.is_valid_admin_storage_request()` checks the `x-admin-token` request
  header against active admin sessions and active admin users.
- The function is SECURITY DEFINER with a fixed `public` search path.
- It returns only a boolean and does not expose session or user data.

4. Video links
- No database column changes are required for YouTube or Vimeo links.
- Existing `learning_content.video_url` values remain supported alongside uploaded files.

5. Security and safety
- Upload, replacement, and deletion remain restricted to active administrators.
- Public users can read media only; they cannot upload, replace, or delete files.
- Existing media and course records are preserved.
- No tables or columns are dropped, renamed, or retyped.
*/

CREATE OR REPLACE FUNCTION public.is_valid_admin_storage_request()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token text;
BEGIN
  BEGIN
    v_token := current_setting('request.headers', true)::json ->> 'x-admin-token';
  EXCEPTION WHEN others THEN
    RETURN false;
  END;

  IF v_token IS NULL OR length(trim(v_token)) = 0 THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.admin_sessions s
    JOIN public.admin_users au ON au.id = s.admin_id
    WHERE s.token = v_token
      AND s.expires_at > now()
      AND au.is_active = true
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_valid_admin_storage_request() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_valid_admin_storage_request() TO anon, authenticated;

DROP POLICY IF EXISTS "Authenticated upload to learning videos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated upload to learning thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update learning videos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated update learning thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete learning videos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated delete learning thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload access for learning videos" ON storage.objects;
DROP POLICY IF EXISTS "Admin upload access for learning thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Admin update access for learning videos" ON storage.objects;
DROP POLICY IF EXISTS "Admin update access for learning thumbnails" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete access for learning videos" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete access for learning thumbnails" ON storage.objects;

CREATE POLICY "Admin upload learning videos with session"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'learning-videos'
  AND public.is_valid_admin_storage_request()
);

CREATE POLICY "Admin upload learning thumbnails with session"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'learning-thumbnails'
  AND public.is_valid_admin_storage_request()
);

CREATE POLICY "Admin update learning videos with session"
ON storage.objects FOR UPDATE
TO anon, authenticated
USING (
  bucket_id = 'learning-videos'
  AND public.is_valid_admin_storage_request()
)
WITH CHECK (
  bucket_id = 'learning-videos'
  AND public.is_valid_admin_storage_request()
);

CREATE POLICY "Admin update learning thumbnails with session"
ON storage.objects FOR UPDATE
TO anon, authenticated
USING (
  bucket_id = 'learning-thumbnails'
  AND public.is_valid_admin_storage_request()
)
WITH CHECK (
  bucket_id = 'learning-thumbnails'
  AND public.is_valid_admin_storage_request()
);

CREATE POLICY "Admin delete learning videos with session"
ON storage.objects FOR DELETE
TO anon, authenticated
USING (
  bucket_id = 'learning-videos'
  AND public.is_valid_admin_storage_request()
);

CREATE POLICY "Admin delete learning thumbnails with session"
ON storage.objects FOR DELETE
TO anon, authenticated
USING (
  bucket_id = 'learning-thumbnails'
  AND public.is_valid_admin_storage_request()
);