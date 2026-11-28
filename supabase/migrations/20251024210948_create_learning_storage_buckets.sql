/*
  # Create Storage Buckets for Learning Content

  ## Purpose
  Create storage buckets for video files and thumbnail images used in learning content.

  ## Changes
  1. Storage Buckets
    - `learning-videos` - Stores uploaded video files (MP4, etc.)
    - `learning-thumbnails` - Stores thumbnail images for videos
  
  2. Security Policies
    - Public read access for all users to view videos and thumbnails
    - Upload access restricted to admin users only
    - Delete access restricted to admin users only

  ## Notes
  - Videos bucket allows large file uploads (up to 500MB)
  - Thumbnails bucket optimized for images (up to 5MB)
  - Both buckets are publicly accessible for viewing
*/

-- Create storage bucket for learning videos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'learning-videos',
  'learning-videos',
  true,
  524288000,
  ARRAY['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo']
)
ON CONFLICT (id) DO NOTHING;

-- Create storage bucket for learning thumbnails
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'learning-thumbnails',
  'learning-thumbnails',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- Drop existing policies if they exist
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
  EXISTS (
    SELECT 1 FROM admin_users
    WHERE admin_users.id = auth.uid()
  )
);

-- Allow admin upload to thumbnails bucket
CREATE POLICY "Admin upload access for learning thumbnails"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'learning-thumbnails' AND
  EXISTS (
    SELECT 1 FROM admin_users
    WHERE admin_users.id = auth.uid()
  )
);

-- Allow admin delete from videos bucket
CREATE POLICY "Admin delete access for learning videos"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'learning-videos' AND
  EXISTS (
    SELECT 1 FROM admin_users
    WHERE admin_users.id = auth.uid()
  )
);

-- Allow admin delete from thumbnails bucket
CREATE POLICY "Admin delete access for learning thumbnails"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'learning-thumbnails' AND
  EXISTS (
    SELECT 1 FROM admin_users
    WHERE admin_users.id = auth.uid()
  )
);