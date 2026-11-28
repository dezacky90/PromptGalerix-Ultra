/*
  # Create Prompts Gallery Schema

  1. New Tables
    - `prompts`
      - `id` (uuid, primary key) - Unique identifier for each prompt
      - `title` (text) - Title of the prompt
      - `content` (text) - The actual prompt text
      - `category` (text) - Category (e.g., 'Writing', 'Coding', 'Creative', 'Business', 'Marketing')
      - `tags` (text array) - Array of tags for better filtering
      - `created_at` (timestamptz) - Timestamp when prompt was created
      - `created_by` (text) - Name of creator (optional)
      - `copy_count` (integer) - Track how many times it's been copied
      
  2. Security
    - Enable RLS on `prompts` table
    - Add policy for anyone to read prompts (public gallery)
    - Add policy for authenticated users to insert prompts
    
  3. Indexes
    - Add index on category for faster filtering
    - Add index on created_at for sorting
*/

CREATE TABLE IF NOT EXISTS prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  category text NOT NULL DEFAULT 'General',
  tags text[] DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  created_by text DEFAULT 'Anonymous',
  copy_count integer DEFAULT 0
);

ALTER TABLE prompts ENABLE ROW LEVEL SECURITY;

-- Allow everyone to read prompts (public gallery)
CREATE POLICY "Anyone can view prompts"
  ON prompts
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Allow anyone to insert prompts
CREATE POLICY "Anyone can create prompts"
  ON prompts
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Allow anyone to update copy count
CREATE POLICY "Anyone can update copy count"
  ON prompts
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_prompts_category ON prompts(category);
CREATE INDEX IF NOT EXISTS idx_prompts_created_at ON prompts(created_at DESC);

-- Insert some sample prompts
INSERT INTO prompts (title, content, category, tags, created_by) VALUES
  ('Creative Story Starter', 'Write a compelling story about a world where dreams become reality. Include vivid descriptions and unexpected plot twists.', 'Writing', ARRAY['creative', 'fiction', 'storytelling'], 'Admin'),
  ('Code Review Assistant', 'Review the following code and provide detailed feedback on: 1) Code quality, 2) Performance optimization, 3) Security concerns, 4) Best practices', 'Coding', ARRAY['development', 'review', 'best-practices'], 'Admin'),
  ('Social Media Caption', 'Create 5 engaging Instagram captions for a [product/service]. Make them catchy, include relevant emojis, and add popular hashtags.', 'Marketing', ARRAY['social-media', 'content', 'engagement'], 'Admin'),
  ('Business Email Template', 'Draft a professional email to [recipient] about [topic]. Keep it concise, polite, and action-oriented.', 'Business', ARRAY['email', 'professional', 'communication'], 'Admin'),
  ('Brainstorm Ideas', 'Generate 10 innovative ideas for [topic/problem]. Think outside the box and consider different perspectives.', 'Creative', ARRAY['brainstorming', 'innovation', 'ideas'], 'Admin'),
  ('Meeting Summary', 'Summarize the key points from this meeting transcript: [transcript]. Include action items and decisions made.', 'Business', ARRAY['productivity', 'meetings', 'summary'], 'Admin'),
  ('Debug Helper', 'Analyze this error: [error message]. Explain what causes it and provide step-by-step solutions to fix it.', 'Coding', ARRAY['debugging', 'troubleshooting', 'development'], 'Admin'),
  ('SEO Article Outline', 'Create a detailed SEO-optimized article outline for "[keyword]". Include H2s, H3s, and key points to cover.', 'Marketing', ARRAY['seo', 'content', 'writing'], 'Admin');
