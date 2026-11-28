/*
  # Create Profiles for Existing Users (v2)
  
  1. Changes
    - Create user_profiles for all existing auth.users who don't have profiles
    - Add function to manually create profile for any user
    - Skip user_preferences as it doesn't exist in this project
    
  2. Security
    - Function uses SECURITY DEFINER to bypass RLS
    - Only creates profiles that don't exist
    
  3. Notes
    - This fixes the issue for users who registered before the trigger was working
    - Also provides a repair function for future issues
*/

-- Create profiles for existing users who don't have them
INSERT INTO public.user_profiles (id, email, full_name)
SELECT 
  au.id,
  au.email,
  COALESCE(au.raw_user_meta_data->>'full_name', 'User')
FROM auth.users au
LEFT JOIN public.user_profiles up ON au.id = up.id
WHERE up.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- Create a function to manually create or repair user profiles
CREATE OR REPLACE FUNCTION create_user_profile_if_missing(p_user_id uuid)
RETURNS void AS $$
DECLARE
  v_email text;
  v_full_name text;
BEGIN
  -- Check if profile already exists
  IF EXISTS (SELECT 1 FROM public.user_profiles WHERE id = p_user_id) THEN
    RAISE NOTICE 'Profile already exists for user %', p_user_id;
    RETURN;
  END IF;
  
  -- Get user data from auth.users
  SELECT email, COALESCE(raw_user_meta_data->>'full_name', 'User')
  INTO v_email, v_full_name
  FROM auth.users
  WHERE id = p_user_id;
  
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'User % not found in auth.users', p_user_id;
  END IF;
  
  -- Create profile
  INSERT INTO public.user_profiles (id, email, full_name)
  VALUES (p_user_id, v_email, v_full_name)
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email, full_name = EXCLUDED.full_name;
  
  RAISE NOTICE 'Successfully created profile for user %', p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to authenticated users
GRANT EXECUTE ON FUNCTION create_user_profile_if_missing(uuid) TO authenticated, anon;