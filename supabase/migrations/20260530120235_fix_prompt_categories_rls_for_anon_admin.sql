/*
  # Fix prompt_categories RLS for admin sessions via anon role

  1. Problem
    - Admin users connect as anon role (not authenticated via Supabase Auth)
    - Existing INSERT/UPDATE/DELETE policies only target authenticated role
    - This prevents admin from editing or deleting categories

  2. Changes
    - Add INSERT policy for anon role with admin session token check
    - Add UPDATE policy for anon role with admin session token check
    - Add DELETE policy for anon role with admin session token check

  3. Security
    - All new policies still require a valid, non-expired admin session token
*/

-- Admin (anon role) can insert categories
CREATE POLICY "Admin anon can insert categories"
  ON prompt_categories
  FOR INSERT
  TO anon
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Admin (anon role) can update categories
CREATE POLICY "Admin anon can update categories"
  ON prompt_categories
  FOR UPDATE
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Admin (anon role) can delete categories
CREATE POLICY "Admin anon can delete categories"
  ON prompt_categories
  FOR DELETE
  TO anon
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Also allow anon admin to read ALL categories (including inactive)
CREATE POLICY "Admin anon can read all categories"
  ON prompt_categories
  FOR SELECT
  TO anon
  USING (
    is_active = true
    OR EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );
