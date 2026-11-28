/*
  # Create prompt categories table

  1. New Tables
    - `prompt_categories`
      - `id` (uuid, primary key)
      - `name` (text, unique, not null) - category display name
      - `slug` (text, unique, not null) - URL-friendly identifier
      - `display_order` (integer, default 0) - ordering position
      - `is_active` (boolean, default true) - whether category is visible
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS on `prompt_categories` table
    - Public read access for active categories (needed for frontend display)
    - Admin-only write access via admin session token

  3. Seed Data
    - Insert all existing categories from the static config to preserve continuity
*/

-- Create the categories table
CREATE TABLE IF NOT EXISTS prompt_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  slug text UNIQUE NOT NULL,
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE prompt_categories ENABLE ROW LEVEL SECURITY;

-- Anyone can read active categories
CREATE POLICY "Anyone can read active categories"
  ON prompt_categories
  FOR SELECT
  TO authenticated, anon
  USING (is_active = true);

-- Admin can read all categories (including inactive)
CREATE POLICY "Admin can read all categories"
  ON prompt_categories
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Admin can insert categories
CREATE POLICY "Admin can insert categories"
  ON prompt_categories
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Admin can update categories
CREATE POLICY "Admin can update categories"
  ON prompt_categories
  FOR UPDATE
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

-- Admin can delete categories
CREATE POLICY "Admin can delete categories"
  ON prompt_categories
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-token'
      AND expires_at > now()
    )
  );

-- Seed existing categories
INSERT INTO prompt_categories (name, slug, display_order, is_active) VALUES
  ('General', 'general', 1, true),
  ('Fashion', 'fashion', 2, true),
  ('Food', 'food', 3, true),
  ('Product', 'product', 4, true),
  ('Personal', 'personal', 5, true),
  ('Video', 'video', 6, true),
  ('Marketing', 'marketing', 7, true),
  ('Agent', 'agent', 8, true),
  ('Free', 'free', 9, true),
  ('Model', 'model', 10, true),
  ('Hand', 'hand', 11, true),
  ('Studio', 'studio', 12, true),
  ('Photography', 'photography', 13, true),
  ('Cinematic', 'cinematic', 14, true),
  ('Advertising', 'advertising', 15, true),
  ('Affiliate', 'affiliate', 16, true),
  ('Storyboard', 'storyboard', 17, true),
  ('Pose', 'pose', 18, true),
  ('Outfits', 'outfits', 19, true),
  ('Effect', 'effect', 20, true),
  ('Filter', 'filter', 21, true)
ON CONFLICT (name) DO NOTHING;

-- Create index for ordering
CREATE INDEX IF NOT EXISTS idx_prompt_categories_order ON prompt_categories(display_order);
CREATE INDEX IF NOT EXISTS idx_prompt_categories_active ON prompt_categories(is_active);
