/*
  # Add Video Support to Learning Content

  1. Schema Changes
    - Add `video_url` field for embedded video links (YouTube, Vimeo, or direct)
    - Add `video_thumbnail_url` field for preview thumbnail images
    - Add `duration_minutes` field to display video length
    - Add `difficulty_level` field for beginner/intermediate/advanced
    - Add `is_published` field to control visibility

  2. Notes
    - video_url supports YouTube, Vimeo, and direct video file URLs
    - duration_minutes is optional but recommended for better UX
    - difficulty_level helps users find appropriate content
    - is_published allows admins to draft content before publishing
    - Existing content columns remain for text-based learning
*/

-- Add new columns to learning_content table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'video_url'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN video_url text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'video_thumbnail_url'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN video_thumbnail_url text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'duration_minutes'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN duration_minutes integer;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'difficulty_level'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN difficulty_level text DEFAULT 'Beginner';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'is_published'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN is_published boolean DEFAULT true;
  END IF;
END $$;

-- Create index for filtering by difficulty and published status
CREATE INDEX IF NOT EXISTS idx_learning_content_difficulty ON learning_content(difficulty_level);
CREATE INDEX IF NOT EXISTS idx_learning_content_published ON learning_content(is_published);

-- Update the public read policy to only show published content
DROP POLICY IF EXISTS "Anyone can view learning content" ON learning_content;
CREATE POLICY "Anyone can view published learning content"
  ON learning_content
  FOR SELECT
  TO public
  USING (is_published = true);

-- Add policy for admins to view all content including drafts
CREATE POLICY "Admins can view all learning content"
  ON learning_content
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );