/*
  # Add Image Support to Prompts Table

  1. Changes
    - Add `image_url` column to store image URLs
    - Add `image_path` column to store Supabase storage path
    - Update existing records to have null image values
    
  2. Storage
    - This migration prepares the table for image storage
    - Images will be stored in Supabase Storage bucket
*/

-- Add image columns to prompts table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'image_url'
  ) THEN
    ALTER TABLE prompts ADD COLUMN image_url text;
  END IF;
  
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'image_path'
  ) THEN
    ALTER TABLE prompts ADD COLUMN image_path text;
  END IF;
END $$;

-- Create storage bucket for prompt images
INSERT INTO storage.buckets (id, name, public)
VALUES ('prompt-images', 'prompt-images', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for prompt-images bucket
DROP POLICY IF EXISTS "Anyone can upload images" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view images" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own images" ON storage.objects;

-- Allow anyone to upload images
CREATE POLICY "Anyone can upload images"
  ON storage.objects
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'prompt-images');

-- Allow anyone to view images
CREATE POLICY "Anyone can view images"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'prompt-images');

-- Allow users to delete images
CREATE POLICY "Users can delete images"
  ON storage.objects
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id = 'prompt-images');
