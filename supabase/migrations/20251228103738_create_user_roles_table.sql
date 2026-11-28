/*
  # Create User Roles Table
  
  1. New Tables
    - `user_roles`
      - Tracks individual role assignments for users
      - Supports multiple roles per user
      - Includes activation status and timestamps
  
  2. Security
    - Enable RLS on user_roles table
    - Users can view their own roles
    - Admins can manage all roles
    - Proper indexing for performance
  
  3. Integration
    - Works alongside user_profiles.user_role for compatibility
    - Supports contributor and affiliate role tracking
*/

-- Create user_roles table
CREATE TABLE IF NOT EXISTS user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'contributor', 'affiliate', 'admin')),
  is_active boolean DEFAULT true,
  assigned_at timestamptz DEFAULT now(),
  assigned_by uuid REFERENCES admin_users(id),
  deactivated_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, role)
);

-- Enable RLS
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view their own roles"
  ON user_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all roles"
  ON user_roles FOR SELECT
  TO authenticated
  USING (is_current_user_admin());

CREATE POLICY "Admins can insert roles"
  ON user_roles FOR INSERT
  TO authenticated
  WITH CHECK (is_current_user_admin());

CREATE POLICY "Admins can update roles"
  ON user_roles FOR UPDATE
  TO authenticated
  USING (is_current_user_admin())
  WITH CHECK (is_current_user_admin());

CREATE POLICY "Admins can delete roles"
  ON user_roles FOR DELETE
  TO authenticated
  USING (is_current_user_admin());

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role);
CREATE INDEX IF NOT EXISTS idx_user_roles_is_active ON user_roles(is_active);

-- Create trigger to update updated_at
CREATE OR REPLACE FUNCTION update_user_roles_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_user_roles_updated_at
  BEFORE UPDATE ON user_roles
  FOR EACH ROW
  EXECUTE FUNCTION update_user_roles_updated_at();

-- Create function to sync user_role from user_profiles to user_roles
CREATE OR REPLACE FUNCTION sync_user_role_to_roles_table()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- If user_role changed, update user_roles table
  IF NEW.user_role IS DISTINCT FROM OLD.user_role THEN
    -- Deactivate old role if it exists
    IF OLD.user_role IS NOT NULL AND OLD.user_role != 'user' THEN
      UPDATE user_roles
      SET is_active = false, deactivated_at = now()
      WHERE user_id = NEW.id AND role = OLD.user_role;
    END IF;
    
    -- Add or activate new role
    IF NEW.user_role IS NOT NULL AND NEW.user_role != 'user' THEN
      INSERT INTO user_roles (user_id, role, is_active, assigned_by)
      VALUES (NEW.id, NEW.user_role, true, NEW.role_assigned_by)
      ON CONFLICT (user_id, role) DO UPDATE
      SET is_active = true, assigned_at = now(), updated_at = now();
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Add trigger to user_profiles
DROP TRIGGER IF EXISTS sync_user_role_trigger ON user_profiles;
CREATE TRIGGER sync_user_role_trigger
  AFTER UPDATE ON user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION sync_user_role_to_roles_table();