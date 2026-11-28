/*
  # Fix Storage Policies for Admin Access

  ## Purpose
  Fix storage bucket policies to properly allow admin users to upload and delete files.
  The issue is that storage policies can't directly reference other tables like admin_users.
  
  ## Solution
  Create a helper function to check if a user is an admin, then use that in storage policies.

  ## Changes
  1. Create helper function to check admin status
  2. Update storage policies to use the helper function
  3. Simplify policies for better compatibility

  ## Security
  - Public read access maintained for all users
  - Upload/delete restricted to authenticated admin users only
*/

-- Create helper function to check if user is admin
CREATE OR REPLACE FUNCTION public.is_admin_user(user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM admin_users
    WHERE admin_users.id = user_id
  );
END;
$$;

-- Drop existing storage policies
DO $$
BEGIN
  DROP POLICY IF EXISTS "Public read access for learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Public read access for learning thumbnails" ON storage.objects;
  DROP POLICY IF EXISTS "Admin upload access for learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Admin upload access for learning thumbnails" ON storage.objects;
  DROP POLICY IF EXISTS "Admin delete access for learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Admin delete access for learning thumbnails" ON storage.objects;
END $$;

-- Allow public read access to videos
CREATE POLICY "Public read access for learning videos"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'learning-videos');

-- Allow public read access to thumbnails
CREATE POLICY "Public read access for learning thumbnails"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'learning-thumbnails');

-- Allow admin upload to videos bucket
CREATE POLICY "Admin upload access for learning videos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'learning-videos' AND
  public.is_admin_user(auth.uid())
);

-- Allow admin upload to thumbnails bucket
CREATE POLICY "Admin upload access for learning thumbnails"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'learning-thumbnails' AND
  public.is_admin_user(auth.uid())
);

-- Allow admin update to videos bucket
CREATE POLICY "Admin update access for learning videos"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'learning-videos' AND
  public.is_admin_user(auth.uid())
);

-- Allow admin update to thumbnails bucket
CREATE POLICY "Admin update access for learning thumbnails"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'learning-thumbnails' AND
  public.is_admin_user(auth.uid())
);

-- Allow admin delete from videos bucket
CREATE POLICY "Admin delete access for learning videos"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'learning-videos' AND
  public.is_admin_user(auth.uid())
);

-- Allow admin delete from thumbnails bucket
CREATE POLICY "Admin delete access for learning thumbnails"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'learning-thumbnails' AND
  public.is_admin_user(auth.uid())
);