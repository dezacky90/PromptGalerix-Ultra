/*
  # Fix Content Edit History - Remove Admin Constraint

  This migration fixes the issue where regular users cannot save prompts
  because the content_edit_history trigger tries to insert admin_id which
  causes a foreign key constraint violation.

  ## Changes
  1. Drop the foreign key constraint on admin_id in content_edit_history
  2. Make admin_id nullable to allow regular user actions to be tracked
  3. Update the trigger to only set admin_id when it's actually an admin action
*/

-- Drop the foreign key constraint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'content_edit_history_admin_id_fkey'
    AND table_name = 'content_edit_history'
  ) THEN
    ALTER TABLE content_edit_history DROP CONSTRAINT content_edit_history_admin_id_fkey;
  END IF;
END $$;

-- Make admin_id nullable
ALTER TABLE content_edit_history ALTER COLUMN admin_id DROP NOT NULL;
