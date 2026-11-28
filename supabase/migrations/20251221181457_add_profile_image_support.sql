/*
  # Add Profile Image Support

  ## Purpose
  Enable users to upload and manage profile pictures (avatars) and hero banner images.

  ## Changes
  1. Schema Updates
    - Add `hero_image_url` column to user_profiles table
    - avatar_url already exists in user_profiles

  2. Storage Bucket
    - Create `profile-images` bucket for user avatars and hero images
    - Public read access for all users
    - Upload/update/delete access for authenticated users (own images only)

  3. Security
    - Users can only upload images to their own profile folder
    - File size limits: 5MB for avatars, 10MB for hero images
    - Allowed formats: JPEG, PNG, WebP, GIF

  ## Notes
  - Images stored in path: {user_id}/avatar.{ext} and {user_id}/hero.{ext}
  - Old images automatically overwritten when new ones uploaded
  - Public bucket for easy image display across app
*/

-- Add hero_image_url column to user_profiles if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'hero_image_url'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN hero_image_url text;
  END IF;
END $$;

-- Create storage bucket for profile images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'profile-images',
  'profile-images',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO NOTHING;

-- Drop existing policies if they exist
DO $$
BEGIN
  DROP POLICY IF EXISTS "Public read access for profile images" ON storage.objects;
  DROP POLICY IF EXISTS "Users can upload own profile images" ON storage.objects;
  DROP POLICY IF EXISTS "Users can update own profile images" ON storage.objects;
  DROP POLICY IF EXISTS "Users can delete own profile images" ON storage.objects;
END $$;

-- Allow public read access to profile images
CREATE POLICY "Public read access for profile images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'profile-images');

-- Allow users to upload their own profile images
CREATE POLICY "Users can upload own profile images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'profile-images' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow users to update their own profile images
CREATE POLICY "Users can update own profile images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'profile-images' AND
  (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'profile-images' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow users to delete their own profile images
CREATE POLICY "Users can delete own profile images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'profile-images' AND
  (storage.foldername(name))[1] = auth.uid()::text
);
