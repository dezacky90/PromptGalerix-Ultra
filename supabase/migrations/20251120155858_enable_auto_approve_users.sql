/*
  # Enable Auto-Approve for New Users

  1. Changes:
    - Change default status from 'pending' to 'approved'
    - Update trigger to automatically approve new users
    - Set approved_at to creation time for new users

  2. Security:
    - Users still go through Supabase Auth
    - RLS policies remain enforced
    - Admins can still manually reject users if needed

  3. Notes:
    - All new users will be automatically approved
    - Existing pending users remain pending (admin must approve manually)
    - This change affects only future registrations
*/

-- Change default status to 'approved' for new users
ALTER TABLE user_profiles 
ALTER COLUMN status SET DEFAULT 'approved';

-- Update the handle_new_user trigger to auto-approve
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
    full_name = COALESCE(EXCLUDED.full_name, user_profiles.full_name),
    status = 'approved',
    approved_at = COALESCE(user_profiles.approved_at, now());

  RETURN NEW;
END;
$$;

-- Optional: Auto-approve all existing pending users (comment out if you want to keep them pending)
-- UPDATE user_profiles 
-- SET status = 'approved', approved_at = COALESCE(approved_at, now())
-- WHERE status = 'pending';
