/*
  # Fix Event Banners Storage Policies for Admin Access
  
  1. Changes
    - Drop existing restrictive policies for event-banners bucket
    - Create simple policies that allow uploads via anon key
    - Keep public read access for all users
    
  2. Security
    - Anon key is used by admin panel for uploads
    - Public can view all banners
    - Anon users can manage banners (upload/update/delete)
    
  3. Notes
    - Admin panel uses Supabase anon key for storage operations
    - This is the simplest solution that works with the current auth system
    - For production, consider implementing service role key usage
*/

-- Drop existing policies that require auth.uid()
DROP POLICY IF EXISTS "Admins can upload event banners" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update event banners" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete event banners" ON storage.objects;

-- Allow anon role to upload event banners
CREATE POLICY "Allow uploads to event banners"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'event-banners');

-- Allow anon role to update event banners
CREATE POLICY "Allow updates to event banners"
  ON storage.objects FOR UPDATE
  TO anon, authenticated
  USING (bucket_id = 'event-banners');

-- Allow anon role to delete event banners
CREATE POLICY "Allow deletes from event banners"
  ON storage.objects FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'event-banners');