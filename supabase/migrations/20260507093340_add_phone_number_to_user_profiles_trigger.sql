/*
  # Sync phone_number from auth metadata to user_profiles

  1. Updates
    - Update handle_new_user trigger to capture phone_number from raw_user_meta_data
    - Backfill existing users who registered with phone_number in metadata

  2. Notes
    - phone_number is stored in auth.users.raw_user_meta_data->>'phone_number' on signup
    - This migration syncs it to user_profiles.phone_number for admin visibility
*/

-- Update handle_new_user to also capture phone_number
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO user_profiles (id, email, full_name, phone_number)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'User'),
    COALESCE(NEW.raw_user_meta_data->>'phone_number', NULL)
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(EXCLUDED.full_name, user_profiles.full_name),
    phone_number = COALESCE(EXCLUDED.phone_number, user_profiles.phone_number);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Backfill phone_number for existing users who have it in metadata
UPDATE user_profiles up
SET phone_number = au.raw_user_meta_data->>'phone_number'
FROM auth.users au
WHERE up.id = au.id
  AND au.raw_user_meta_data->>'phone_number' IS NOT NULL
  AND au.raw_user_meta_data->>'phone_number' != ''
  AND (up.phone_number IS NULL OR up.phone_number = '');
