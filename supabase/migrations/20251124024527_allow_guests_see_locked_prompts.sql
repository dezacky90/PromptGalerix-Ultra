/*
  # Allow Guests to See Locked Prompts (With Visual Lock Indicator)
  
  1. Changes
    - Update prompts SELECT policy to allow everyone (including guests) to see ALL prompts
    - Locked prompts will be visible but with lock indicator in UI
    - Access control happens at detail view level, not list view
  
  2. User Experience
    - Guest users can see locked prompts in gallery with lock icon
    - Free tier users can see locked prompts with lock icon
    - When clicking locked prompt, they'll be prompted to upgrade
    - Only Basic/Premium members can access full locked content
  
  3. Security
    - All prompts are visible in list view
    - Content access control enforced in application layer
    - Locked status is visible to all users
*/

-- Drop the restrictive policy
DROP POLICY IF EXISTS "Prompts visible based on membership tier" ON prompts;

-- Create new policy: Everyone can see all prompts (including locked ones)
CREATE POLICY "Everyone can view all prompts in gallery"
  ON prompts
  FOR SELECT
  TO public
  USING (true);
