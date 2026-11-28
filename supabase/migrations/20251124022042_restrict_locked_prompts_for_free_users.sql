/*
  # Restrict Locked Prompts for Free Users Only

  1. Changes
    - Update prompts SELECT policy to restrict locked content based on membership tier
    - Free users can ONLY see unlocked prompts (is_locked = false)
    - Basic and Premium members can see ALL prompts (locked and unlocked)
    - Admins can see everything
  
  2. Security
    - Free tier users (tier_slug = 'free') are restricted to unlocked content only
    - Basic and Premium users have full access to all content
    - Anonymous users are treated as free tier (can only see unlocked prompts)
  
  3. User Experience
    - Free users don't see locked prompts at all in the gallery
    - Basic and Premium members see all prompts including locked ones
    - Locked prompts are available only after upgrading from free tier
*/

-- Drop the existing overly permissive policy
DROP POLICY IF EXISTS "Everyone can view all prompts" ON prompts;

-- Create new policy: Content visibility based on membership tier
CREATE POLICY "Prompts visible based on membership tier"
  ON prompts
  FOR SELECT
  TO public
  USING (
    -- Always show unlocked content to everyone
    (is_locked = false)
    OR
    -- Show locked content only to authenticated users with Basic or Premium membership
    (
      auth.uid() IS NOT NULL
      AND
      EXISTS (
        SELECT 1
        FROM user_subscriptions us
        JOIN membership_tiers mt ON us.tier_id = mt.id
        WHERE us.user_id = auth.uid()
        AND us.status = 'active'
        AND mt.slug IN ('basic', 'premium')
      )
    )
    OR
    -- Admins can see everything
    EXISTS (
      SELECT 1 FROM admin_users
      WHERE admin_users.id = auth.uid()
    )
  );

-- Create helper function to check if user has premium access
CREATE OR REPLACE FUNCTION user_has_premium_access(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tier_slug text;
BEGIN
  -- Get user's current tier
  SELECT mt.slug INTO v_tier_slug
  FROM user_subscriptions us
  JOIN membership_tiers mt ON us.tier_id = mt.id
  WHERE us.user_id = p_user_id
  AND us.status = 'active'
  LIMIT 1;
  
  -- Return true if user has basic or premium tier
  RETURN v_tier_slug IN ('basic', 'premium');
END;
$$;

-- Add index for better performance on subscription checks
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_status 
  ON user_subscriptions(user_id, status);
