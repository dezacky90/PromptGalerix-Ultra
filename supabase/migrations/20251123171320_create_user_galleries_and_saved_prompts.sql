/*
  # Create User Galleries and Saved Prompts System

  1. Schema Changes to Prompts Table
    - Add `user_id` (uuid) - Creator of the prompt
    - Add `is_public` (boolean) - Visibility setting
    - Add `save_count` (integer) - Number of saves
    - Add `share_count` (integer) - Number of shares
    - Add `view_count` (integer) - Number of views
    - Add `share_enabled` (boolean) - Can be shared

  2. New Tables
    - `user_saved_prompts`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key) - User who saved
      - `prompt_id` (uuid, foreign key) - Prompt being saved
      - `notes` (text, nullable) - Personal notes
      - `saved_at` (timestamptz) - When saved
      - UNIQUE(user_id, prompt_id) - Can't save same prompt twice

    - `saved_collections`
      - `id` (uuid, primary key)
      - `user_id` (uuid, foreign key)
      - `name` (text) - Collection name
      - `description` (text, nullable)
      - `icon` (text, nullable) - Icon name
      - `is_public` (boolean) - Public visibility
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

    - `collection_items`
      - `id` (uuid, primary key)
      - `collection_id` (uuid, foreign key)
      - `prompt_id` (uuid, foreign key)
      - `order_index` (integer) - Display order
      - `added_at` (timestamptz)
      - UNIQUE(collection_id, prompt_id)

  3. Security
    - Enable RLS on all tables
    - Users can only see their own saved prompts
    - Users can only manage their own collections
    - Public prompts visible to all

  4. Notes
    - Default "Favorites" collection created for each user
    - Save count incremented via trigger
    - Share count tracked for analytics
*/

-- Add new columns to prompts table
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prompts' AND column_name = 'user_id'
  ) THEN
    ALTER TABLE prompts ADD COLUMN user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prompts' AND column_name = 'is_public'
  ) THEN
    ALTER TABLE prompts ADD COLUMN is_public boolean DEFAULT true;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prompts' AND column_name = 'save_count'
  ) THEN
    ALTER TABLE prompts ADD COLUMN save_count integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prompts' AND column_name = 'share_count'
  ) THEN
    ALTER TABLE prompts ADD COLUMN share_count integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prompts' AND column_name = 'view_count'
  ) THEN
    ALTER TABLE prompts ADD COLUMN view_count integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'prompts' AND column_name = 'share_enabled'
  ) THEN
    ALTER TABLE prompts ADD COLUMN share_enabled boolean DEFAULT true;
  END IF;
END $$;

-- Create user_saved_prompts table
CREATE TABLE IF NOT EXISTS user_saved_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt_id uuid NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  notes text,
  saved_at timestamptz DEFAULT now(),
  UNIQUE(user_id, prompt_id)
);

-- Create saved_collections table
CREATE TABLE IF NOT EXISTS saved_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  icon text DEFAULT 'bookmark',
  is_public boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create collection_items table
CREATE TABLE IF NOT EXISTS collection_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collection_id uuid NOT NULL REFERENCES saved_collections(id) ON DELETE CASCADE,
  prompt_id uuid NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  order_index integer DEFAULT 0,
  added_at timestamptz DEFAULT now(),
  UNIQUE(collection_id, prompt_id)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_prompts_user_id ON prompts(user_id);
CREATE INDEX IF NOT EXISTS idx_prompts_is_public ON prompts(is_public);
CREATE INDEX IF NOT EXISTS idx_prompts_save_count ON prompts(save_count DESC);
CREATE INDEX IF NOT EXISTS idx_user_saved_prompts_user_id ON user_saved_prompts(user_id);
CREATE INDEX IF NOT EXISTS idx_user_saved_prompts_prompt_id ON user_saved_prompts(prompt_id);
CREATE INDEX IF NOT EXISTS idx_saved_collections_user_id ON saved_collections(user_id);
CREATE INDEX IF NOT EXISTS idx_collection_items_collection_id ON collection_items(collection_id);
CREATE INDEX IF NOT EXISTS idx_collection_items_prompt_id ON collection_items(prompt_id);

-- Enable RLS
ALTER TABLE user_saved_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for user_saved_prompts
CREATE POLICY "Users can view their own saved prompts"
  ON user_saved_prompts
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can save prompts"
  ON user_saved_prompts
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own saved prompts"
  ON user_saved_prompts
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their saved prompt notes"
  ON user_saved_prompts
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- RLS Policies for saved_collections
CREATE POLICY "Users can view their own collections"
  ON saved_collections
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Anyone can view public collections"
  ON saved_collections
  FOR SELECT
  USING (is_public = true);

CREATE POLICY "Users can create their own collections"
  ON saved_collections
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own collections"
  ON saved_collections
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own collections"
  ON saved_collections
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- RLS Policies for collection_items
CREATE POLICY "Users can view items in their collections"
  ON collection_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM saved_collections
      WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
    )
  );

CREATE POLICY "Anyone can view items in public collections"
  ON collection_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM saved_collections
      WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.is_public = true
    )
  );

CREATE POLICY "Users can add items to their collections"
  ON collection_items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM saved_collections
      WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can remove items from their collections"
  ON collection_items
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM saved_collections
      WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update items in their collections"
  ON collection_items
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM saved_collections
      WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM saved_collections
      WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
    )
  );

-- Trigger to increment save_count when prompt is saved
CREATE OR REPLACE FUNCTION increment_save_count()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE prompts
  SET save_count = save_count + 1
  WHERE id = NEW.prompt_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_increment_save_count
  AFTER INSERT ON user_saved_prompts
  FOR EACH ROW
  EXECUTE FUNCTION increment_save_count();

-- Trigger to decrement save_count when prompt is unsaved
CREATE OR REPLACE FUNCTION decrement_save_count()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE prompts
  SET save_count = GREATEST(0, save_count - 1)
  WHERE id = OLD.prompt_id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trigger_decrement_save_count
  AFTER DELETE ON user_saved_prompts
  FOR EACH ROW
  EXECUTE FUNCTION decrement_save_count();

-- Function to create default Favorites collection for new users
CREATE OR REPLACE FUNCTION create_default_collection()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO saved_collections (user_id, name, description, icon)
  VALUES (NEW.id, 'Favorites', 'My favorite prompts', 'heart');
  RETURN NEW;
END;
$$;

-- Create trigger on user_profiles to create default collection
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger 
    WHERE tgname = 'trigger_create_default_collection'
  ) THEN
    CREATE TRIGGER trigger_create_default_collection
      AFTER INSERT ON user_profiles
      FOR EACH ROW
      EXECUTE FUNCTION create_default_collection();
  END IF;
END $$;