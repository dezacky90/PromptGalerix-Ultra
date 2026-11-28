# Admin Registration Setup Instructions

## Issue
If you're seeing "Username is already taken" for all usernames, it means the database migration for admin registration hasn't been applied yet.

## Solution

You need to apply the migration file to your Supabase database. Here are the steps:

### Option 1: Using Supabase Dashboard (Recommended)

1. Go to your Supabase Dashboard: https://app.supabase.com/project/crsxttkzonqakgouckdg
2. Navigate to **SQL Editor** in the left sidebar
3. Click **New Query**
4. Copy and paste the entire contents of this file: `supabase/migrations/20251024220000_add_admin_registration_support.sql`
5. Click **Run** to execute the migration
6. You should see a success message

### Option 2: Using Supabase CLI

If you have Supabase CLI installed:

```bash
supabase db push
```

### Option 3: Manual SQL Execution

Run this SQL directly in your Supabase SQL Editor:

```sql
-- Add new columns to admin_users if they don't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'email'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN email text UNIQUE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'full_name'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN full_name text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'is_active'
  ) THEN
    ALTER TABLE admin_users ADD COLUMN is_active boolean DEFAULT true;
  END IF;
END $$;

-- Function: Check if username is available
CREATE OR REPLACE FUNCTION check_username_available(p_username text)
RETURNS boolean
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM admin_users WHERE LOWER(username) = LOWER(p_username)
  );
END;
$$;

-- Function: Register new admin
CREATE OR REPLACE FUNCTION register_new_admin(
  p_username text,
  p_password text,
  p_email text DEFAULT NULL,
  p_full_name text DEFAULT NULL
)
RETURNS TABLE(admin_id uuid, username text, email text, success boolean, message text)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_admin_id uuid;
  v_username_clean text;
  v_email_clean text;
BEGIN
  -- Clean and validate inputs
  v_username_clean := TRIM(p_username);
  v_email_clean := TRIM(LOWER(p_email));

  -- Validate username is not empty
  IF v_username_clean = '' OR v_username_clean IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is required';
    RETURN;
  END IF;

  -- Validate username length
  IF LENGTH(v_username_clean) < 3 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username must be at least 3 characters';
    RETURN;
  END IF;

  -- Validate username is available
  IF NOT check_username_available(v_username_clean) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Username is already taken';
    RETURN;
  END IF;

  -- Validate password strength
  IF p_password IS NULL OR LENGTH(p_password) < 6 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Password must be at least 6 characters';
    RETURN;
  END IF;

  -- Validate email if provided
  IF v_email_clean IS NOT NULL AND v_email_clean != '' THEN
    IF v_email_clean !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Invalid email format';
      RETURN;
    END IF;

    -- Check email uniqueness
    IF EXISTS (SELECT 1 FROM admin_users WHERE LOWER(email) = v_email_clean) THEN
      RETURN QUERY SELECT NULL::uuid, NULL::text, NULL::text, false, 'Email is already registered';
      RETURN;
    END IF;
  END IF;

  -- Create admin user
  INSERT INTO admin_users (username, password_hash, email, full_name, is_active)
  VALUES (
    v_username_clean,
    crypt(p_password, gen_salt('bf')),
    NULLIF(v_email_clean, ''),
    NULLIF(TRIM(p_full_name), ''),
    true
  )
  RETURNING id INTO v_admin_id;

  -- Return success
  RETURN QUERY
  SELECT
    v_admin_id,
    v_username_clean,
    v_email_clean,
    true,
    'Admin account created successfully'::text;
END;
$$;

-- Update existing default admin to have active status
UPDATE admin_users
SET is_active = true
WHERE is_active IS NULL;
```

## Testing

After applying the migration:

1. Go to `/admin/register` in your application
2. Try entering a username
3. You should now see:
   - Green checkmark if the username is available
   - Red X if the username is taken
   - The ability to register new admin accounts

## Default Admin Account

The default admin account credentials are:
- Username: `admin`
- Password: `admin123`

**IMPORTANT:** Change these credentials in production!

## Troubleshooting

If you still see issues:

1. **Check browser console** - Look for any error messages
2. **Verify migration was applied** - Run this in SQL Editor:
   ```sql
   SELECT * FROM information_schema.columns
   WHERE table_name = 'admin_users';
   ```
   You should see columns: id, username, password_hash, created_at, last_login, email, full_name, is_active

3. **Test the functions** - Run in SQL Editor:
   ```sql
   SELECT check_username_available('testuser');
   ```
   Should return `true` for a new username

4. **Check permissions** - Ensure the functions have SECURITY DEFINER set

## Need Help?

Open the browser console (F12) when trying to register. Any errors will be logged there with helpful information.
