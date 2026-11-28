/*
  # Add token_cost column to pro_tools

  1. Changes
    - `pro_tools` table: add `token_cost` (integer) column
      - Stores the number of tokens consumed per generation/use
      - Default value of 0 means free / not applicable
  2. Notes
    - Existing rows will default to 0 (no cost shown)
    - Admin can update each tool's cost via the management panel
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'pro_tools' AND column_name = 'token_cost'
  ) THEN
    ALTER TABLE pro_tools ADD COLUMN token_cost integer NOT NULL DEFAULT 0;
  END IF;
END $$;
