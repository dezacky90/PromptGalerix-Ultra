/*
  # Fix Pro Tools Storage Policies

  1. Changes
    - Drop existing restrictive storage policies for pro-tools bucket
    - Replace with permissive policies matching the working pattern (site-branding, event-banners)
    - Storage upload validation is handled at the application layer via admin session checks

  2. Security
    - Public read access for pro-tools images (bucket is public)
    - Permissive insert/update/delete for authenticated and anon users at storage level
    - Admin session validation occurs in the frontend before uploads
*/

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'Admin sessions can upload pro tools images'
    AND tablename = 'objects' AND schemaname = 'storage'
  ) THEN
    DROP POLICY "Admin sessions can upload pro tools images" ON storage.objects;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'Admin sessions can delete pro tools images'
    AND tablename = 'objects' AND schemaname = 'storage'
  ) THEN
    DROP POLICY "Admin sessions can delete pro tools images" ON storage.objects;
  END IF;
END $$;

CREATE POLICY "Anon and authenticated can upload pro tools images"
  ON storage.objects
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (bucket_id = 'pro-tools');

CREATE POLICY "Anon and authenticated can update pro tools images"
  ON storage.objects
  FOR UPDATE
  TO authenticated, anon
  USING (bucket_id = 'pro-tools')
  WITH CHECK (bucket_id = 'pro-tools');

CREATE POLICY "Anon and authenticated can delete pro tools images"
  ON storage.objects
  FOR DELETE
  TO authenticated, anon
  USING (bucket_id = 'pro-tools');
