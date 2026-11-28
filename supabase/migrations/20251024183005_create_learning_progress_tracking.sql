/*
  # Create Learning Progress Tracking System

  1. New Tables
    - `user_learning_progress`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key) - Links to user_profiles
      - `learning_content_id` (uuid, foreign key) - Links to learning_content
      - `is_completed` (boolean) - Completion status
      - `watch_percentage` (integer) - For video progress (0-100)
      - `last_watched_at` (timestamptz) - Last viewing timestamp
      - `completed_at` (timestamptz, nullable) - When completed
      - `created_at` (timestamptz) - First view timestamp

    - `user_bookmarks`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key) - Links to user_profiles
      - `learning_content_id` (uuid, foreign key) - Links to learning_content
      - `created_at` (timestamptz) - When bookmarked

  2. Security
    - Enable RLS on all tables
    - Users can only manage their own progress and bookmarks
    - Public can read learning content (already set)

  3. Functions
    - Function to update or create progress
    - Function to calculate overall completion percentage
    - Function to get user's completed courses count

  4. Notes
    - watch_percentage tracks video playback position
    - is_completed is true when user finishes the video/course
    - Bookmarks allow users to save favorite courses
    - Progress is tracked per user per course
*/

-- Create user_learning_progress table
CREATE TABLE IF NOT EXISTS user_learning_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  learning_content_id uuid NOT NULL REFERENCES learning_content(id) ON DELETE CASCADE,
  is_completed boolean DEFAULT false,
  watch_percentage integer DEFAULT 0 CHECK (watch_percentage >= 0 AND watch_percentage <= 100),
  last_watched_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, learning_content_id)
);

-- Create user_bookmarks table
CREATE TABLE IF NOT EXISTS user_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  learning_content_id uuid NOT NULL REFERENCES learning_content(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, learning_content_id)
);

-- Enable RLS
ALTER TABLE user_learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_bookmarks ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_learning_progress
CREATE POLICY "Users can view their own progress"
  ON user_learning_progress
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own progress"
  ON user_learning_progress
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own progress"
  ON user_learning_progress
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own progress"
  ON user_learning_progress
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- RLS Policies for user_bookmarks
CREATE POLICY "Users can view their own bookmarks"
  ON user_bookmarks
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own bookmarks"
  ON user_bookmarks
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own bookmarks"
  ON user_bookmarks
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_learning_progress_user_id ON user_learning_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_user_learning_progress_content_id ON user_learning_progress(learning_content_id);
CREATE INDEX IF NOT EXISTS idx_user_learning_progress_completed ON user_learning_progress(is_completed);
CREATE INDEX IF NOT EXISTS idx_user_bookmarks_user_id ON user_bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_user_bookmarks_content_id ON user_bookmarks(learning_content_id);

-- Function to upsert learning progress
CREATE OR REPLACE FUNCTION upsert_learning_progress(
  p_user_id uuid,
  p_learning_content_id uuid,
  p_watch_percentage integer,
  p_is_completed boolean DEFAULT false
)
RETURNS void AS $$
BEGIN
  INSERT INTO user_learning_progress (
    user_id,
    learning_content_id,
    watch_percentage,
    is_completed,
    last_watched_at,
    completed_at
  )
  VALUES (
    p_user_id,
    p_learning_content_id,
    p_watch_percentage,
    p_is_completed,
    now(),
    CASE WHEN p_is_completed THEN now() ELSE NULL END
  )
  ON CONFLICT (user_id, learning_content_id)
  DO UPDATE SET
    watch_percentage = p_watch_percentage,
    is_completed = p_is_completed,
    last_watched_at = now(),
    completed_at = CASE 
      WHEN p_is_completed AND user_learning_progress.completed_at IS NULL 
      THEN now() 
      ELSE user_learning_progress.completed_at 
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's completion percentage
CREATE OR REPLACE FUNCTION get_user_completion_percentage(p_user_id uuid)
RETURNS integer AS $$
DECLARE
  total_courses integer;
  completed_courses integer;
  completion_pct integer;
BEGIN
  SELECT COUNT(*) INTO total_courses FROM learning_content;
  
  IF total_courses = 0 THEN
    RETURN 0;
  END IF;
  
  SELECT COUNT(*) INTO completed_courses
  FROM user_learning_progress
  WHERE user_id = p_user_id AND is_completed = true;
  
  completion_pct := (completed_courses * 100) / total_courses;
  
  RETURN completion_pct;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's completed courses count
CREATE OR REPLACE FUNCTION get_completed_courses_count(p_user_id uuid)
RETURNS integer AS $$
DECLARE
  completed_count integer;
BEGIN
  SELECT COUNT(*) INTO completed_count
  FROM user_learning_progress
  WHERE user_id = p_user_id AND is_completed = true;
  
  RETURN completed_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;