/*
  # Fix Prompts SELECT Policy - Show All Content to Guests with Lock Status

  1. Changes
    - Drop existing restrictive SELECT policy that hides locked content from guests
    - Create new SELECT policy that shows ALL content to everyone
    - Guests can see locked content (with is_locked flag) but frontend will handle the blur/lock overlay
    - Authenticated users see everything normally
  
  2. Security
    - All users can VIEW all prompts (read-only)
    - Frontend PromptCard component handles locked content display with blur and "Login to Access" overlay
    - Only authenticated users can interact with locked content (handled by frontend)
    - UPDATE/DELETE policies remain restricted to authenticated users only
  
  3. User Experience
    - Guests see all content cards including locked ones
    - Locked content shows with blur effect and lock icon overlay
    - Click on locked content prompts "Login to Access"
    - Authenticated users interact normally with all content
*/

-- Drop the restrictive policy
DROP POLICY IF EXISTS "Authenticated users see all prompts, guests see unlocked only" ON prompts;

-- Create new policy: Everyone can see all prompts
-- Frontend will handle the locked content display
CREATE POLICY "Everyone can view all prompts"
  ON prompts
  FOR SELECT
  TO public
  USING (true);
