/*
  # Add AI Model Tag to Prompts

  ## Summary
  Adds an `ai_model` column to the `prompts` table so admins can tag each content
  item with the AI model used to generate it.

  ## Changes
  - `prompts` table: new `ai_model` column (text, nullable)

  ## Supported AI Models
  - nano banana pro
  - nano banana fast
  - ChatGPT
  - Grok
  - Vio
  - Seedance 2.0

  ## Notes
  - Column is nullable so existing content is not affected
  - No RLS changes needed as existing policies already cover this column
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'prompts' AND column_name = 'ai_model'
  ) THEN
    ALTER TABLE prompts ADD COLUMN ai_model text DEFAULT NULL;
  END IF;
END $$;
