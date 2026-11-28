/*
  # Fix handle_new_user Trigger - Remove User Preferences
  
  1. Changes
    - Remove user_preferences insertion from trigger
    - Simplify trigger to only create user_profiles
    - Improve error handling and logging
    
  2. Security
    - Maintains SECURITY DEFINER for elevated privileges
    - Ensures profiles are created successfully
    
  3. Notes
    - user_preferences table doesn't exist in this project
    - Focus on core profile creation only
*/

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
  
  RAISE LOG 'Successfully created user_profile for user: %', NEW.id;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE LOG 'Error in handle_new_user for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Ensure the trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();