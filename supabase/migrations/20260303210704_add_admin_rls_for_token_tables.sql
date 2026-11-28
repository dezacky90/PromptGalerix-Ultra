/*
  # Admin RLS Policies for Token Tables

  ## Summary
  Adds admin session-based RLS policies so the admin panel can read all
  user_tokens and token_transactions records (without filtering by user_id).

  ## Changes
  - user_tokens: add SELECT policy for admin sessions
  - token_transactions: add SELECT policy for admin sessions
  - token_packages: add full CRUD policies for admin sessions
*/

CREATE POLICY "Admin can read all token balances"
  ON user_tokens FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

CREATE POLICY "Admin can read all token transactions"
  ON token_transactions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

CREATE POLICY "Admin can manage token packages"
  ON token_packages FOR SELECT
  TO anon
  USING (true);

CREATE POLICY "Admin can insert token packages"
  ON token_packages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

CREATE POLICY "Admin can update token packages"
  ON token_packages FOR UPDATE
  TO authenticated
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

CREATE POLICY "Admin can delete token packages"
  ON token_packages FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );
