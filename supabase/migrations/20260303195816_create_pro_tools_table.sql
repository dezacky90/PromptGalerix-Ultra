/*
  # Create Pro Tools Table

  1. New Tables
    - `pro_tools`
      - `id` (uuid, primary key)
      - `name` (text, not null) - Tool name
      - `description` (text) - Short description
      - `icon_name` (text) - Lucide icon identifier
      - `color_from` (text) - Gradient start color class
      - `color_to` (text) - Gradient end color class
      - `image_url` (text) - Optional custom image URL
      - `size` (text) - Bento grid size: small, medium, large
      - `display_order` (integer) - Sort order
      - `is_active` (boolean) - Whether tool is visible
      - `is_coming_soon` (boolean) - Coming soon badge
      - `external_url` (text) - Optional link when tool launches
      - `created_at` / `updated_at` (timestamptz)

  2. Security
    - Enable RLS on `pro_tools` table
    - Public can read active tools
    - Admin sessions can manage all tools

  3. Storage
    - Create `pro-tools` bucket for tool images

  4. Seed Data
    - Insert 10 default AI tools
*/

CREATE TABLE IF NOT EXISTS pro_tools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  icon_name text DEFAULT 'Zap',
  color_from text DEFAULT 'from-blue-500',
  color_to text DEFAULT 'to-cyan-500',
  image_url text,
  size text DEFAULT 'small' CHECK (size IN ('small', 'medium', 'large')),
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  is_coming_soon boolean DEFAULT true,
  external_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE pro_tools ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active pro tools"
  ON pro_tools
  FOR SELECT
  TO authenticated, anon
  USING (is_active = true);

CREATE POLICY "Admin sessions can insert pro tools"
  ON pro_tools
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  );

CREATE POLICY "Admin sessions can update pro tools"
  ON pro_tools
  FOR UPDATE
  TO authenticated, anon
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  );

CREATE POLICY "Admin sessions can delete pro tools"
  ON pro_tools
  FOR DELETE
  TO authenticated, anon
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  );

CREATE INDEX IF NOT EXISTS idx_pro_tools_display_order ON pro_tools (display_order);
CREATE INDEX IF NOT EXISTS idx_pro_tools_is_active ON pro_tools (is_active);

INSERT INTO storage.buckets (id, name, public)
VALUES ('pro-tools', 'pro-tools', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Anyone can view pro tools images"
  ON storage.objects
  FOR SELECT
  TO authenticated, anon
  USING (bucket_id = 'pro-tools');

CREATE POLICY "Admin sessions can upload pro tools images"
  ON storage.objects
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (
    bucket_id = 'pro-tools'
    AND EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  );

CREATE POLICY "Admin sessions can delete pro tools images"
  ON storage.objects
  FOR DELETE
  TO authenticated, anon
  USING (
    bucket_id = 'pro-tools'
    AND EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE token = current_setting('request.headers', true)::json->>'x-admin-session'
      AND expires_at > now()
    )
  );

INSERT INTO pro_tools (name, description, icon_name, color_from, color_to, size, display_order) VALUES
  ('AI Image Generator', 'Create stunning visuals from text prompts', 'Image', 'from-rose-500', 'to-orange-500', 'large', 1),
  ('AI Copywriter', 'Generate compelling marketing copy', 'FileText', 'from-blue-500', 'to-cyan-500', 'small', 2),
  ('AI Video Creator', 'Transform ideas into video content', 'Video', 'from-emerald-500', 'to-teal-500', 'small', 3),
  ('AI Chat Assistant', 'Your intelligent conversation partner for any task', 'MessageSquare', 'from-sky-500', 'to-blue-600', 'medium', 4),
  ('Code Generator', 'Write clean code in any language', 'Code', 'from-gray-700', 'to-gray-900', 'small', 5),
  ('AI Music Studio', 'Compose original music and soundtracks', 'Music', 'from-amber-500', 'to-orange-600', 'small', 6),
  ('AI Design Tool', 'Create professional designs, logos, and brand assets with AI assistance', 'Palette', 'from-pink-500', 'to-rose-600', 'large', 7),
  ('AI Brain', 'Advanced reasoning and analysis', 'Brain', 'from-cyan-500', 'to-blue-500', 'small', 8),
  ('Magic Editor', 'One-click photo and content editing', 'Wand2', 'from-teal-500', 'to-emerald-600', 'small', 9),
  ('AI Workflow', 'Automate repetitive tasks with intelligent workflows and pipelines', 'Layers', 'from-orange-500', 'to-red-500', 'medium', 10);
