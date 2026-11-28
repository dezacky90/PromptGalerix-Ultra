/*
  # Create reference-images storage bucket

  Public bucket for temporary reference images used in AI image generation.
  Images are publicly readable so KIE API can fetch them by URL.
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'reference-images',
  'reference-images',
  true,
  10485760,
  ARRAY['image/jpeg','image/png','image/webp','image/gif']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can upload reference images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'reference-images');

CREATE POLICY "Reference images are publicly readable"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'reference-images');

CREATE POLICY "Users can delete own reference images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'reference-images' AND auth.uid()::text = (storage.foldername(name))[1]);
