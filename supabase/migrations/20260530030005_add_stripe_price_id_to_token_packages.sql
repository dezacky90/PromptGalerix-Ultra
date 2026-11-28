/*
  # Add Stripe Price ID to Token Packages & Create Token Purchases Table

  1. Modified Tables
    - `token_packages`
      - Added `stripe_price_id` (text) - links to Stripe Price for checkout

  2. New Tables
    - `token_purchases`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `package_id` (uuid, references token_packages)
      - `stripe_session_id` (text) - Stripe Checkout Session ID
      - `stripe_payment_intent_id` (text) - Stripe Payment Intent ID
      - `tokens_credited` (integer) - total tokens given (base + bonus)
      - `amount_paid` (numeric) - amount in MYR
      - `status` (text) - pending, completed, failed
      - `created_at` (timestamptz)
      - `completed_at` (timestamptz)

  3. Security
    - Enable RLS on `token_purchases`
    - Users can read their own purchases
    - Admin sessions can read all purchases
*/

-- Add stripe_price_id to token_packages
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'token_packages' AND column_name = 'stripe_price_id'
  ) THEN
    ALTER TABLE token_packages ADD COLUMN stripe_price_id text;
  END IF;
END $$;

-- Create token_purchases table
CREATE TABLE IF NOT EXISTS token_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  package_id uuid REFERENCES token_packages(id),
  stripe_session_id text,
  stripe_payment_intent_id text,
  tokens_credited integer NOT NULL DEFAULT 0,
  amount_paid numeric(10,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz DEFAULT now(),
  completed_at timestamptz
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_token_purchases_user_id ON token_purchases(user_id);
CREATE INDEX IF NOT EXISTS idx_token_purchases_stripe_session_id ON token_purchases(stripe_session_id);
CREATE INDEX IF NOT EXISTS idx_token_purchases_status ON token_purchases(status);
CREATE INDEX IF NOT EXISTS idx_token_purchases_created_at ON token_purchases(created_at DESC);

-- Enable RLS
ALTER TABLE token_purchases ENABLE ROW LEVEL SECURITY;

-- Users can read their own purchases
CREATE POLICY "Users can read own token purchases"
  ON token_purchases FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Admin sessions can read all purchases
CREATE POLICY "Admin can read all token purchases"
  ON token_purchases FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = (current_setting('request.headers', true)::json->>'x-admin-token')::text
      AND expires_at > now()
    )
  );
