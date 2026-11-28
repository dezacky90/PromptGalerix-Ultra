/*
  # Fix User Profile Creation with Better Error Handling

  1. Changes
    - Improve handle_new_user() function with comprehensive error handling
    - Add BEGIN/END transaction block for atomicity
    - Add RAISE NOTICE for debugging
    - Ensure both user_profiles and user_preferences are created together
    - Handle edge cases with better null checking

  2. Security
    - Maintains SECURITY DEFINER to bypass RLS
    - Function runs with elevated privileges to create initial records
    
  3. Notes
    - This fixes potential race conditions or silent failures
    - Adds better error reporting for debugging
    - Ensures atomic creation of both profile and preferences
*/

-- Drop and recreate the trigger function with better error handling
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
    RAISE EXCEPTION 'User email cannot be empty';
  END IF;
  
  -- Log the operation for debugging
  RAISE NOTICE 'Creating profile for user: % with email: %', NEW.id, v_email;
  
  -- Insert into user_profiles
  BEGIN
    INSERT INTO public.user_profiles (id, email, full_name)
    VALUES (NEW.id, v_email, v_full_name);
    
    RAISE NOTICE 'Successfully created user_profile for user: %', NEW.id;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE NOTICE 'User profile already exists for user: %', NEW.id;
      -- If profile exists, don't fail, just continue
    WHEN OTHERS THEN
      RAISE EXCEPTION 'Failed to create user_profile: %', SQLERRM;
  END;
  
  -- Insert into user_preferences
  BEGIN
    INSERT INTO public.user_preferences (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
    
    RAISE NOTICE 'Successfully created user_preferences for user: %', NEW.id;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE EXCEPTION 'Failed to create user_preferences: %', SQLERRM;
  END;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'handle_new_user failed for user %: %', NEW.id, SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ensure the trigger is properly set up
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON public.user_profiles TO authenticated;
GRANT ALL ON public.user_preferences TO authenticated;
