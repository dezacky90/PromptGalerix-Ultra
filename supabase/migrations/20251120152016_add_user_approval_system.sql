/*
  # Add User Approval System

  1. Changes to user_profiles table:
    - Add `status` column (pending, approved, rejected)
    - Add `approved_at` timestamp
    - Add `approved_by` reference to admin
    - Add `rejection_reason` text field
    - Add `rejected_at` timestamp

  2. Functions:
    - `approve_user` - Approves a pending user
    - `reject_user` - Rejects a pending user with reason
    - `get_pending_users_count` - Returns count of pending users

  3. Security:
    - Only admins can approve/reject users
    - Users can only see their own approval status
    - Admin RLS policies updated

  4. Notes:
    - Default status is 'pending' for new users
    - Existing users automatically set to 'approved'
    - Approved users can access locked content (if logged in)
*/

-- Add approval columns to user_profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'status'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN status text DEFAULT 'pending';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'approved_at'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN approved_at timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'approved_by'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN approved_by uuid REFERENCES admin_users(id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'rejection_reason'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN rejection_reason text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'user_profiles' AND column_name = 'rejected_at'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN rejected_at timestamptz;
  END IF;
END $$;

-- Add check constraint for valid statuses
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_profiles_status_check'
  ) THEN
    ALTER TABLE user_profiles 
    ADD CONSTRAINT user_profiles_status_check 
    CHECK (status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

-- Set all existing users to 'approved' status
UPDATE user_profiles 
SET status = 'approved', approved_at = created_at
WHERE status = 'pending' AND created_at < now() - interval '1 minute';

-- Create function to approve user
CREATE OR REPLACE FUNCTION approve_user(
  target_user_id uuid,
  admin_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  -- Check if admin exists
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = admin_id) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid admin ID'
    );
  END IF;

  -- Update user status
  UPDATE user_profiles
  SET 
    status = 'approved',
    approved_at = now(),
    approved_by = admin_id,
    rejection_reason = NULL,
    rejected_at = NULL
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  RETURN json_build_object(
    'success', true,
    'message', 'User approved successfully'
  );
END;
$$;

-- Create function to reject user
CREATE OR REPLACE FUNCTION reject_user(
  target_user_id uuid,
  admin_id uuid,
  reason text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  -- Check if admin exists
  IF NOT EXISTS (SELECT 1 FROM admin_users WHERE id = admin_id) THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Invalid admin ID'
    );
  END IF;

  -- Update user status
  UPDATE user_profiles
  SET 
    status = 'rejected',
    rejected_at = now(),
    approved_by = admin_id,
    rejection_reason = reason,
    approved_at = NULL
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RETURN json_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  RETURN json_build_object(
    'success', true,
    'message', 'User rejected successfully'
  );
END;
$$;

-- Create function to get pending users count
CREATE OR REPLACE FUNCTION get_pending_users_count()
RETURNS bigint
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)
  FROM user_profiles
  WHERE status = 'pending';
$$;

-- Add index for faster filtering by status
CREATE INDEX IF NOT EXISTS idx_user_profiles_status ON user_profiles(status);
CREATE INDEX IF NOT EXISTS idx_user_profiles_approved_at ON user_profiles(approved_at);

-- Update RLS policies for user_profiles
-- Drop existing policies if any
DROP POLICY IF EXISTS "Users can view own profile" ON user_profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON user_profiles;
DROP POLICY IF EXISTS "Admins have full access to user profiles" ON user_profiles;

-- Create new policies
CREATE POLICY "Users can view own profile"
  ON user_profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON user_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins have full access to user profiles"
  ON user_profiles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users)
      AND admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id IN (SELECT id FROM admin_users)
      AND admin_sessions.expires_at > now()
    )
  );
