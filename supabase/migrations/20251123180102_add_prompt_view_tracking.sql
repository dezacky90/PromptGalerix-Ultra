/*
  # Add Prompt View Tracking

  1. Changes
    - Add `view_count` column to prompts table to track how many times a prompt has been viewed
    - Create function `increment_prompt_views` to safely increment view count
    - Add index on view_count for analytics queries

  2. Security
    - Function is accessible to all users (no RLS restriction needed for viewing)
    - Uses atomic increment to prevent race conditions
*/

-- Add view_count column to prompts table if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'view_count'
  ) THEN
    ALTER TABLE prompts ADD COLUMN view_count integer DEFAULT 0 NOT NULL;
  END IF;
END $$;

-- Create index on view_count for analytics
CREATE INDEX IF NOT EXISTS idx_prompts_view_count ON prompts(view_count DESC);

-- Create function to increment prompt views
CREATE OR REPLACE FUNCTION increment_prompt_views(prompt_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE prompts
  SET view_count = view_count + 1
  WHERE id = prompt_id;
END;
$$;
