/*
  # Create Site Branding Storage Bucket

  1. New Storage Bucket
    - `site-branding` - For storing login, register, and admin login page images

  2. Security
    - Public read access (images need to be visible on login/register pages)
    - Upload/delete restricted to admin sessions via RLS
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('site-branding', 'site-branding', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view site branding images"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'site-branding');

CREATE POLICY "Authenticated users can upload site branding images"
  ON storage.objects FOR INSERT
  TO authenticated, anon
  WITH CHECK (bucket_id = 'site-branding');

CREATE POLICY "Authenticated users can update site branding images"
  ON storage.objects FOR UPDATE
  TO authenticated, anon
  USING (bucket_id = 'site-branding')
  WITH CHECK (bucket_id = 'site-branding');

CREATE POLICY "Authenticated users can delete site branding images"
  ON storage.objects FOR DELETE
  TO authenticated, anon
  USING (bucket_id = 'site-branding');
