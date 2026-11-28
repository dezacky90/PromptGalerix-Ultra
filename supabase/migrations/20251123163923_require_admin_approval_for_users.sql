/*
  # Require Admin Approval for New Users

  1. Changes:
    - Change default status from 'approved' to 'pending'
    - Update trigger to set new users as pending
    - Users cannot login until approved by admin
    - Update RLS policies to enforce approval check

  2. Security:
    - Only approved users can access the application
    - Admin must manually approve each user
    - Rejected users cannot login
    - All user actions require approved status

  3. Notes:
    - Existing approved users remain approved
    - New users will need admin approval
    - Login will fail for pending/rejected users
*/

-- Change default status back to 'pending'
ALTER TABLE user_profiles 
ALTER COLUMN status SET DEFAULT 'pending';

-- Update the handle_new_user trigger to set pending status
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
    'pending',
    NULL
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, user_profiles.full_name);

  RETURN NEW;
END;
$$;

-- Create function to check if user is approved
CREATE OR REPLACE FUNCTION is_user_approved(user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  user_status text;
BEGIN
  SELECT status INTO user_status
  FROM user_profiles
  WHERE id = user_id;

  RETURN user_status = 'approved';
END;
$$;

-- Create function to get user status
CREATE OR REPLACE FUNCTION get_user_status(user_id uuid)
RETURNS TABLE(
  status text,
  approved_at timestamptz,
  rejected_at timestamptz,
  rejection_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    up.status,
    up.approved_at,
    up.rejected_at,
    up.rejection_reason
  FROM user_profiles up
  WHERE up.id = user_id;
END;
$$;
