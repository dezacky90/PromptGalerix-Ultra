/*
  # Add Premium-Only Features to Membership System

  1. Updates to Membership Tiers
    - Remove "Affiliate Program" from Free tier
    - Add "My Gallerix" feature to Basic and Premium tiers
    - Add "Contributor Access" feature to Basic and Premium tiers
    - Keep "Affiliate Program" in Basic and Premium tiers
  
  2. Feature Descriptions
    - **My Gallerix**: Create and showcase your personal prompt collection
    - **Contributor Access**: Submit your own prompts to the gallery
    - **Affiliate Program**: Earn commission by referring new members
  
  3. Notes
    - Free tier will have limited features only
    - Basic (RM29/month) and Premium (RM89/year) get all three premium features
    - These features will show "Coming Soon" status initially
*/

-- Update Free tier - remove premium features
UPDATE membership_tiers
SET 
  features = '[
    "Free access Gallery",
    "E-Learning",
    "Free Group Telegram",
    "Free Join Class Basic"
  ]'::jsonb,
  description = 'Limited access to get started'
WHERE slug = 'free';

-- Update Basic tier - add all premium features
UPDATE membership_tiers
SET 
  features = '[
    "Unlimited Access Prompt",
    "E-Learning",
    "Basic Support",
    "Free Group Telegram",
    "My Gallerix - Create your collection",
    "Contributor Access - Submit prompts",
    "Affiliate Program - Earn commissions",
    "All Features Updated",
    "Cancel Anytime"
  ]'::jsonb,
  description = 'Full access with premium features'
WHERE slug = 'basic';

-- Update Premium tier - add all premium features
UPDATE membership_tiers
SET 
  features = '[
    "Unlimited Access Prompt",
    "E-Learning",
    "Priority Support",
    "Free Group Telegram",
    "My Gallerix - Create your collection",
    "Contributor Access - Submit prompts",
    "Affiliate Program - Earn commissions",
    "All Features Updated",
    "Lifetime Access"
  ]'::jsonb,
  description = 'One-time payment for lifetime premium access'
WHERE slug = 'premium';
