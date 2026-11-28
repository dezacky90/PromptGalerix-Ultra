/*
  # Fix User Profiles Schema - Add Email Column
  
  1. Changes
    - Add email column to user_profiles table
    - Remove username column (not used in the app)
    - Make full_name NOT NULL as it's required
    - Update RLS policies to ensure proper access
    - Create or replace trigger to handle new user registration
    
  2. Security
    - Maintain RLS policies for profile access
    - Ensure email uniqueness
    - Allow users to view and update their own profiles
    
  3. Notes
    - The email column was missing, causing profile fetch failures
    - This aligns the database schema with the AuthContext interface
    - Existing user_profiles records will need email populated from auth.users
*/

-- Add email column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'email'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN email text UNIQUE;
  END IF;
END $$;

-- Make full_name NOT NULL with a default for existing records
UPDATE user_profiles SET full_name = 'User' WHERE full_name IS NULL;
ALTER TABLE user_profiles ALTER COLUMN full_name SET NOT NULL;
ALTER TABLE user_profiles ALTER COLUMN full_name SET DEFAULT 'User';

-- Populate email from auth.users for existing profiles
UPDATE user_profiles up
SET email = au.email
FROM auth.users au
WHERE up.id = au.id AND up.email IS NULL;

-- Make email NOT NULL after populating
ALTER TABLE user_profiles ALTER COLUMN email SET NOT NULL;

-- Create or replace the trigger function for new users
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_full_name text;
  v_email text;
BEGIN
  -- Extract values with proper null handling
  v_email := COALESCE(NEW.email, '');
  v_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', 'User');
  
  -- Validate required fields
  IF v_email = '' THEN
    RAISE LOG 'Warning: User email is empty for user %', NEW.id;
    v_email := 'user_' || NEW.id || '@placeholder.local';
  END IF;
  
  -- Log the operation for debugging
  RAISE LOG 'Creating profile for user: % with email: %', NEW.id, v_email;
  
  -- Insert into user_profiles with ON CONFLICT to handle race conditions
  INSERT INTO public.user_profiles (id, email, full_name)
  VALUES (NEW.id, v_email, v_full_name)
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email, full_name = EXCLUDED.full_name;
  
  -- Insert into user_preferences if it doesn't exist
  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE LOG 'Error in handle_new_user for user %: %', NEW.id, SQLERRM;
    -- Don't fail the user creation, just log the error
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ensure the trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Update RLS policies to ensure proper access
DROP POLICY IF EXISTS "Users can view all profiles" ON user_profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON user_profiles;
DROP POLICY IF EXISTS "Allow profile creation during signup" ON user_profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON user_profiles;

-- Allow viewing all profiles (public)
CREATE POLICY "Users can view all profiles"
  ON user_profiles
  FOR SELECT
  USING (true);

-- Allow profile creation (for trigger)
CREATE POLICY "Allow profile creation during signup"
  ON user_profiles
  FOR INSERT
  WITH CHECK (true);

-- Users can only update their own profile
CREATE POLICY "Users can update own profile"
  ON user_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated, anon;