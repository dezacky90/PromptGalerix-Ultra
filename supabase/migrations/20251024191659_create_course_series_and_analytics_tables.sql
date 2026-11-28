/*
  # Create Course Series and User Analytics Tables

  1. New Tables
    - `course_series`
      - `id` (uuid, primary key) - Unique identifier for series
      - `title` (text) - Series name/title
      - `description` (text) - Series description
      - `category` (text) - Series category
      - `cover_image_url` (text, nullable) - Series cover image
      - `is_published` (boolean) - Visibility status
      - `order_index` (integer) - Display order
      - `created_at` (timestamptz) - Creation timestamp
      - `updated_at` (timestamptz) - Last update timestamp

    - `user_analytics_cache`
      - `id` (uuid, primary key) - Unique identifier
      - `metric_name` (text) - Name of the cached metric
      - `metric_value` (jsonb) - Cached metric data
      - `calculated_at` (timestamptz) - When metric was calculated
      - `expires_at` (timestamptz) - Cache expiration time

  2. Schema Updates
    - Add `series_id` (uuid, nullable) to `learning_content` table
    - Add `course_number` (integer) to `learning_content` for series ordering

  3. Security
    - Enable RLS on all new tables
    - Public can view published series
    - Admins can manage all series data
    - Analytics cache is admin-only access

  4. Indexes
    - Index on series_id for learning_content lookups
    - Index on metric_name for analytics cache queries
    - Index on user_profiles created_at for registration analytics
    - Index on is_published for filtering published series

  5. Notes
    - Course series groups related videos into playlists
    - Analytics cache improves dashboard performance
    - Series can be published or hidden
    - Videos can exist without being in a series
*/

-- Create course_series table
CREATE TABLE IF NOT EXISTS course_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  cover_image_url text,
  is_published boolean DEFAULT true,
  order_index integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create user_analytics_cache table
CREATE TABLE IF NOT EXISTS user_analytics_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name text UNIQUE NOT NULL,
  metric_value jsonb NOT NULL,
  calculated_at timestamptz DEFAULT now(),
  expires_at timestamptz DEFAULT (now() + interval '1 hour')
);

-- Add columns to learning_content table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'series_id'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN series_id uuid REFERENCES course_series(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'learning_content' AND column_name = 'course_number'
  ) THEN
    ALTER TABLE learning_content ADD COLUMN course_number integer DEFAULT 0;
  END IF;
END $$;

-- Enable RLS
ALTER TABLE course_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_analytics_cache ENABLE ROW LEVEL SECURITY;

-- RLS Policies for course_series
CREATE POLICY "Anyone can view published series"
  ON course_series
  FOR SELECT
  TO public
  USING (is_published = true);

CREATE POLICY "Admins can view all series"
  ON course_series
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can insert series"
  ON course_series
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can update series"
  ON course_series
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

CREATE POLICY "Admins can delete series"
  ON course_series
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- RLS Policies for user_analytics_cache (admin only)
CREATE POLICY "Admins can view analytics cache"
  ON user_analytics_cache
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can insert analytics cache"
  ON user_analytics_cache
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

CREATE POLICY "Admins can update analytics cache"
  ON user_analytics_cache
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

CREATE POLICY "Admins can delete analytics cache"
  ON user_analytics_cache
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_course_series_published ON course_series(is_published);
CREATE INDEX IF NOT EXISTS idx_course_series_order ON course_series(order_index);
CREATE INDEX IF NOT EXISTS idx_learning_content_series ON learning_content(series_id);
CREATE INDEX IF NOT EXISTS idx_learning_content_course_number ON learning_content(course_number);
CREATE INDEX IF NOT EXISTS idx_user_analytics_metric_name ON user_analytics_cache(metric_name);
CREATE INDEX IF NOT EXISTS idx_user_profiles_created_at ON user_profiles(created_at);

-- Trigger for updated_at on course_series
DROP TRIGGER IF EXISTS update_course_series_updated_at ON course_series;
CREATE TRIGGER update_course_series_updated_at
  BEFORE UPDATE ON course_series
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
