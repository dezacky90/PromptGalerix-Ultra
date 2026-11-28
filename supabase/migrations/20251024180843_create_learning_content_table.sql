/*
  # Create Learning Content Table

  1. New Tables
    - `learning_content`
      - `id` (uuid, primary key)
      - `title` (text) - The title of the learning content
      - `description` (text) - Short description of the learning content
      - `content` (text) - The full content/explanation
      - `category` (text) - Category (e.g., Beginner, Advanced, Tips, Best Practices)
      - `icon_type` (text) - Icon type identifier (book, lightbulb, sparkles)
      - `order_index` (integer) - For controlling display order
      - `created_at` (timestamptz) - Timestamp of creation
      - `updated_at` (timestamptz) - Timestamp of last update

  2. Security
    - Enable RLS on `learning_content` table
    - Add policy for public read access (anyone can view learning content)
    - Add policy for authenticated admin users to manage content
*/

CREATE TABLE IF NOT EXISTS learning_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  icon_type text NOT NULL DEFAULT 'book',
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE learning_content ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view learning content"
  ON learning_content
  FOR SELECT
  TO public
  USING (true);

CREATE POLICY "Admins can insert learning content"
  ON learning_content
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can update learning content"
  ON learning_content
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can delete learning content"
  ON learning_content
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE INDEX IF NOT EXISTS idx_learning_content_order ON learning_content(order_index);
CREATE INDEX IF NOT EXISTS idx_learning_content_category ON learning_content(category);
