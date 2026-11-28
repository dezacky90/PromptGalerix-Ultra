/*
  # Allow Anonymous Read for User Subscriptions
  
  1. Changes
    - Add SELECT policy for anon role on user_subscriptions
    - Enable admin dashboard to read subscription data
  
  2. Security
    - Only SELECT is allowed for anon
    - INSERT/UPDATE/DELETE still require authentication
    - Data is read-only for non-authenticated users
*/

-- Allow anon role to read user_subscriptions
-- This enables admin dashboard (using custom auth) to fetch subscription data
CREATE POLICY "Allow anon to view user subscriptions"
  ON user_subscriptions
  FOR SELECT
  TO anon
  USING (true);
