/*
  # Create Admin Auth Users - Correct Version

  ## Purpose
  Create auth.users entries for admin users to enable storage uploads.

  ## Changes
  1. Create function to sync admin users to auth.users (without generated columns)
  2. Trigger for new admin users
  3. Sync existing admins

  ## Security
  - Proper auth schema compliance
  - Admin metadata included
*/

-- Function to create auth user for admin
CREATE OR REPLACE FUNCTION public.create_auth_user_for_admin(admin_uuid uuid, admin_username text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  admin_email text;
  temp_password text;
BEGIN
  admin_email := 'admin-' || admin_uuid::text || '@system.local';
  temp_password := encode(gen_random_bytes(32), 'hex');
  
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = admin_uuid) THEN
    INSERT INTO auth.users (
      id,
      instance_id,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      role,
      aud
    ) VALUES (
      admin_uuid,
      '00000000-0000-0000-0000-000000000000',
      admin_email,
      crypt(temp_password, gen_salt('bf')),
      NOW(),
      jsonb_build_object('provider', 'email', 'providers', ARRAY['email'], 'admin_id', admin_uuid::text, 'is_admin', true),
      jsonb_build_object('username', admin_username, 'is_admin', true),
      NOW(),
      NOW(),
      'authenticated',
      'authenticated'
    );
    
    INSERT INTO auth.identities (
      provider_id,
      user_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      admin_uuid::text,
      admin_uuid,
      jsonb_build_object('sub', admin_uuid::text, 'email', admin_email, 'email_verified', true),
      'email',
      NOW(),
      NOW(),
      NOW()
    );
  END IF;
END;
$$;

-- Sync existing admins
DO $$
DECLARE
  admin_record RECORD;
BEGIN
  FOR admin_record IN SELECT id, username FROM admin_users LOOP
    PERFORM public.create_auth_user_for_admin(admin_record.id, admin_record.username);
  END LOOP;
END $$;

-- Trigger for new admins
CREATE OR REPLACE FUNCTION public.sync_new_admin_to_auth()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  PERFORM public.create_auth_user_for_admin(NEW.id, NEW.username);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_admin_user_created ON admin_users;

CREATE TRIGGER on_admin_user_created
  AFTER INSERT ON admin_users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_new_admin_to_auth();