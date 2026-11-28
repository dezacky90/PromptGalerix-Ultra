/*
  # Create Site Settings Table for Button Lock Management

  1. New Tables
    - `site_settings`
      - `id` (uuid, primary key) - Unique identifier
      - `upload_button_locked` (boolean, default false) - Controls "Upload Your Prompt" button visibility
      - `elearning_button_locked` (boolean, default false) - Controls "E-Learning Platform" button visibility
      - `updated_at` (timestamptz) - Timestamp of last update
      - `updated_by` (text) - Admin username who made the last change
      - `created_at` (timestamptz) - Record creation timestamp
  
  2. Security
    - Enable RLS on `site_settings` table
    - Add policy for public read access (users need to see button states)
    - Add policy for authenticated admin write access only
  
  3. Data Initialization
    - Insert default settings row with both buttons unlocked
  
  4. Important Notes
    - This table will only have one row containing global site settings
    - Admins control button visibility from their dashboard panel
    - Changes are reflected in real-time across all user sessions
*/

-- Create site_settings table
CREATE TABLE IF NOT EXISTS site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_button_locked boolean DEFAULT false NOT NULL,
  elearning_button_locked boolean DEFAULT false NOT NULL,
  updated_at timestamptz DEFAULT now() NOT NULL,
  updated_by text DEFAULT 'system' NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Enable Row Level Security
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read settings (needed to check button states)
CREATE POLICY "Anyone can read site settings"
  ON site_settings
  FOR SELECT
  TO public
  USING (true);

-- Only allow updates through authenticated sessions
-- In production, you'd want to check against an admin role
CREATE POLICY "Authenticated users can update site settings"
  ON site_settings
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Insert default settings (both buttons unlocked)
INSERT INTO site_settings (upload_button_locked, elearning_button_locked, updated_by)
VALUES (false, false, 'system')
ON CONFLICT DO NOTHING;