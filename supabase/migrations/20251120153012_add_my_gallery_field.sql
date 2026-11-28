/*
  # Add My Gallery Field to User Profiles

  1. Changes:
    - Add `my_gallery` text field to user_profiles table
    - Field is optional (nullable)
    - Stores URL to user's gallery/portfolio

  2. Notes:
    - Users can add their gallery/portfolio link during registration
    - Can be updated later in profile settings
*/

-- Add my_gallery column to user_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'my_gallery'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN my_gallery text;
  END IF;
END $$;

-- Add comment for documentation
COMMENT ON COLUMN user_profiles.my_gallery IS 'URL to user gallery or portfolio';
