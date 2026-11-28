/*
  # Create User Prompt Activity Tracking

  1. New Tables
    - `user_prompt_copies`
      - `id` (uuid, primary key)
      - `user_id` (uuid, references auth.users)
      - `prompt_id` (uuid, references prompts)
      - `created_at` (timestamp)
      - Tracks when users copy prompts for analytics
  
  2. Changes
    - Add indexes for fast queries
    - Create materialized view for top users by prompt copies
    - Create function to track prompt copy activity
    
  3. Security
    - Enable RLS on user_prompt_copies
    - Users can insert their own copy records
    - Authenticated users can view all records
    - Create policies for data access
*/

-- Create user_prompt_copies table
CREATE TABLE IF NOT EXISTS user_prompt_copies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt_id uuid REFERENCES prompts(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_user_prompt_copies_user_id ON user_prompt_copies(user_id);
CREATE INDEX IF NOT EXISTS idx_user_prompt_copies_prompt_id ON user_prompt_copies(prompt_id);
CREATE INDEX IF NOT EXISTS idx_user_prompt_copies_created_at ON user_prompt_copies(created_at DESC);

-- Enable RLS
ALTER TABLE user_prompt_copies ENABLE ROW LEVEL SECURITY;

-- Policy: Users can insert their own copy records
CREATE POLICY "Users can track their own prompt copies"
  ON user_prompt_copies
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Policy: Authenticated users can view all copy records
CREATE POLICY "Authenticated users can view copy activity"
  ON user_prompt_copies
  FOR SELECT
  TO authenticated
  USING (true);

-- Function to get top users by prompt copies
CREATE OR REPLACE FUNCTION get_top_users_by_copies(
  p_limit integer DEFAULT 10
)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  email text,
  avatar_url text,
  total_copies bigint,
  last_copy_at timestamptz
) 
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    up.id,
    up.full_name,
    up.email,
    up.avatar_url,
    COUNT(upc.id) as total_copies,
    MAX(upc.created_at) as last_copy_at
  FROM user_profiles up
  INNER JOIN user_prompt_copies upc ON up.id = upc.user_id
  GROUP BY up.id, up.full_name, up.email, up.avatar_url
  HAVING COUNT(upc.id) > 0
  ORDER BY total_copies DESC, last_copy_at DESC
  LIMIT p_limit;
END;
$$;

-- Function to record prompt copy
CREATE OR REPLACE FUNCTION record_prompt_copy(
  p_user_id uuid,
  p_prompt_id uuid
)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO user_prompt_copies (user_id, prompt_id)
  VALUES (p_user_id, p_prompt_id);
END;
$$;