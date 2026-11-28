/*
  # Create Countdown Timer Settings Table

  1. New Tables
    - `countdown_settings`
      - `id` (uuid, primary key) - Unique identifier
      - `name` (text) - Setting name for reference
      - `target_date` (timestamptz) - Target date for countdown
      - `is_active` (boolean) - Whether countdown is active
      - `title` (text) - Display title for the offer
      - `description` (text) - Display description
      - `button_text` (text) - CTA button text
      - `button_url` (text) - CTA button link
      - `created_at` (timestamptz) - Creation timestamp
      - `updated_at` (timestamptz) - Last update timestamp

  2. Security
    - Enable RLS on `countdown_settings` table
    - Add policy for public read access (anon users can view active countdowns)
    - Add policy for admin-only write access

  3. Data
    - Insert default countdown timer setting
*/

CREATE TABLE IF NOT EXISTS countdown_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Limited Offer',
  target_date timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  is_active boolean DEFAULT true,
  title text DEFAULT 'Lifetime PromptGalerix',
  description text DEFAULT 'Get unlimited access forever - One payment, lifetime benefits!',
  button_text text DEFAULT 'Get Offer Now →',
  button_url text DEFAULT 'https://nazzakrie.onpay.my/order/form/20',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE countdown_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active countdowns"
  ON countdown_settings
  FOR SELECT
  TO public
  USING (is_active = true);

CREATE POLICY "Admins can manage countdown settings"
  ON countdown_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users 
      WHERE admin_users.email = auth.jwt()->>'email'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users 
      WHERE admin_users.email = auth.jwt()->>'email'
    )
  );

-- Insert default countdown setting
INSERT INTO countdown_settings (name, target_date, title, description, button_text, button_url)
VALUES (
  'Lifetime Offer 2025',
  '2025-12-31 23:59:59+00'::timestamptz,
  'Lifetime PromptGalerix',
  'Get unlimited access forever - One payment, lifetime benefits!',
  'Get Offer Now →',
  'https://nazzakrie.onpay.my/order/form/20'
)
ON CONFLICT DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_countdown_settings_active ON countdown_settings(is_active);
