/*
# Restore the reference image bucket for AI prompt assistance

1. Purpose
- Restores the public temporary storage bucket used when the admin asks AI to read an uploaded prompt image.
- The Edge Function uploads the compressed image with the service role, gives KIE Codex a temporary public URL, then removes the file after analysis.

2. Storage bucket
- `reference-images`: public bucket for short-lived reference images.
- Allowed image formats: JPEG, JPG, PNG, WEBP, and GIF.
- Maximum file size: 10 MB.

3. Security
- Public read access is limited to objects inside the `reference-images` bucket so KIE Codex can fetch the temporary URL.
- Upload and cleanup are performed by the server-side Edge Function with the service role; no client-side secret is exposed.
- The policy is recreated idempotently so this migration can be safely applied again.

4. Important notes
- Images are temporary and are deleted by the Edge Function after each analysis attempt.
- This change does not alter prompt records or user data.
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'reference-images',
  'reference-images',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Reference images are publicly readable" ON storage.objects;
CREATE POLICY "Reference images are publicly readable"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'reference-images');