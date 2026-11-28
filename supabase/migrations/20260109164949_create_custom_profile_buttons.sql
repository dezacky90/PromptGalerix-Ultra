/*
  # Create Custom Profile Buttons System

  1. New Table
    - `custom_profile_buttons`
      - `id` (uuid, primary key)
      - `title` (text) - Button text display
      - `url` (text) - Button link URL
      - `icon_name` (text) - Lucide icon name
      - `display_order` (integer) - Order of button (1, 2, 3)
      - `is_active` (boolean) - Show/hide button
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS
    - Everyone can view active buttons
    - Only admins can manage buttons

  3. Features
    - Admin can customize 3 buttons with custom links
    - Buttons appear on profile page
    - Support for icon customization
    - Can enable/disable individual buttons
*/

-- Create custom_profile_buttons table
CREATE TABLE IF NOT EXISTS custom_profile_buttons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  url text NOT NULL,
  icon_name text NOT NULL DEFAULT 'Link',
  display_order integer NOT NULL CHECK (display_order BETWEEN 1 AND 3),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(display_order)
);

-- Create index for ordering
CREATE INDEX IF NOT EXISTS idx_custom_profile_buttons_display_order 
ON custom_profile_buttons(display_order) WHERE is_active = true;

-- Enable RLS
ALTER TABLE custom_profile_buttons ENABLE ROW LEVEL SECURITY;

-- RLS: Everyone can view active buttons
CREATE POLICY "Anyone can view active custom profile buttons"
  ON custom_profile_buttons
  FOR SELECT
  USING (is_active = true);

-- RLS: Admins can view all buttons (including inactive)
CREATE POLICY "Admins can view all custom profile buttons"
  ON custom_profile_buttons
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- RLS: Admins can manage buttons
CREATE POLICY "Admins can manage custom profile buttons"
  ON custom_profile_buttons
  FOR ALL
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

-- Insert default 3 buttons (inactive by default)
INSERT INTO custom_profile_buttons (title, url, icon_name, display_order, is_active) VALUES
  ('Custom Plugin 1', 'https://example.com/plugin1', 'Puzzle', 1, false),
  ('Custom Plugin 2', 'https://example.com/plugin2', 'Package', 2, false),
  ('Custom Plugin 3', 'https://example.com/plugin3', 'Zap', 3, false)
ON CONFLICT (display_order) DO NOTHING;

-- Function to update custom button (admin only)
CREATE OR REPLACE FUNCTION update_custom_profile_button(
  p_button_id uuid,
  p_title text,
  p_url text,
  p_icon_name text,
  p_is_active boolean
)
RETURNS void
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
  -- Verify admin access
  IF NOT EXISTS (
    SELECT 1 FROM admin_users WHERE id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required';
  END IF;

  -- Update button
  UPDATE custom_profile_buttons
  SET 
    title = p_title,
    url = p_url,
    icon_name = p_icon_name,
    is_active = p_is_active,
    updated_at = now()
  WHERE id = p_button_id;
END;
$$;

-- Enable realtime for live updates
ALTER PUBLICATION supabase_realtime ADD TABLE custom_profile_buttons;