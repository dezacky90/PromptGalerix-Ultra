/*
  # Add Storyboard Field to Prompts Table

  1. Changes
    - Add `storyboard` column to `prompts` table
      - Type: text
      - Nullable: true
      - Description: Optional storyboard or description for the prompt
  
  2. Notes
    - This field will allow users to add additional context or storyboard
      information when uploading prompts
*/

-- Add storyboard column to prompts table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'storyboard'
  ) THEN
    ALTER TABLE prompts ADD COLUMN storyboard text;
  END IF;
END $$;
