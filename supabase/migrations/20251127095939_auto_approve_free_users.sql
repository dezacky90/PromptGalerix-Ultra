/*
  # Auto Approve Free Users on Signup

  1. Changes
    - Update handle_new_user function to auto-approve free users
    - Free users get 'approved' status immediately
    - No admin approval needed for free tier
    - Approved timestamp set automatically

  2. Behavior
    - New users are instantly approved
    - Can login and use app immediately
    - Start with free tier subscription
    - Admin approval not required

  3. Security
    - Safe for free tier users
    - RLS policies still enforced
    - Users still restricted to free features
*/

-- Update handle_new_user to auto-approve new users
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.user_profiles (
    id,
    email,
    full_name,
    status,
    approved_at
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'approved',
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, user_profiles.full_name);

  RETURN NEW;
END;
$$;

-- Update default status to approved
ALTER TABLE user_profiles 
ALTER COLUMN status SET DEFAULT 'approved';
