/*
  # Fix Storage Upload - Bypass Email Confirmation for Admin

  ## Purpose
  Enable admin users to upload videos and thumbnails without email confirmation.
  The current system creates Supabase auth users for admins but they may not be 
  confirmed, which blocks storage uploads.

  ## Changes
  1. Modify storage policies to allow uploads from authenticated users
  2. Add helper function to auto-confirm admin auth users
  3. Simplify storage access for admin operations

  ## Security
  - Public read access maintained for all users
  - Upload/Delete restricted to authenticated users (admins use Supabase auth)
  - Admin validation happens at application layer

  ## Notes
  - Admin users are created with email format: admin-{id}@system.local
  - These are system users, not real email addresses
*/

-- Function to auto-confirm admin auth users on signup
CREATE OR REPLACE FUNCTION public.auto_confirm_admin_users()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Auto-confirm users with admin email pattern
  IF NEW.email LIKE 'admin-%@system.local' THEN
    NEW.email_confirmed_at = NOW();
  END IF;
  
  RETURN NEW;
END;
$$;

-- Drop trigger if exists and recreate
DROP TRIGGER IF EXISTS on_auth_user_created_auto_confirm ON auth.users;

-- Create trigger to auto-confirm admin users
CREATE TRIGGER on_auth_user_created_auto_confirm
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_confirm_admin_users();

-- Update existing admin users to be confirmed
UPDATE auth.users
SET email_confirmed_at = NOW()
WHERE email LIKE 'admin-%@system.local'
  AND email_confirmed_at IS NULL;

-- Drop existing storage policies
DO $$
BEGIN
  DROP POLICY IF EXISTS "Public read access for learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Public read access for learning thumbnails" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated upload to learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated upload to learning thumbnails" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated update learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated update learning thumbnails" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated delete learning videos" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated delete learning thumbnails" ON storage.objects;
END $$;

-- Public read policies (unchanged)
CREATE POLICY "Public read access for learning videos"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'learning-videos');

CREATE POLICY "Public read access for learning thumbnails"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'learning-thumbnails');

-- Upload policies - allow authenticated users
CREATE POLICY "Authenticated upload to learning videos"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'learning-videos');

CREATE POLICY "Authenticated upload to learning thumbnails"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'learning-thumbnails');

-- Update policies
CREATE POLICY "Authenticated update learning videos"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'learning-videos')
WITH CHECK (bucket_id = 'learning-videos');

CREATE POLICY "Authenticated update learning thumbnails"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'learning-thumbnails')
WITH CHECK (bucket_id = 'learning-thumbnails');

-- Delete policies
CREATE POLICY "Authenticated delete learning videos"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'learning-videos');

CREATE POLICY "Authenticated delete learning thumbnails"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'learning-thumbnails');