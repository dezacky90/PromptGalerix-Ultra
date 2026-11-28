/*
  # Add Subtitle Field to Prompts

  1. Changes
    - Add `subtitle` column to `prompts` table
    - Optional text field for admin to explain what the prompt is used for
    - Displayed below the title on prompt cards

  2. Notes
    - Column is nullable, no default needed
    - Existing prompts will show no subtitle until updated
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'subtitle'
  ) THEN
    ALTER TABLE prompts ADD COLUMN subtitle text;
  END IF;
END $$;
