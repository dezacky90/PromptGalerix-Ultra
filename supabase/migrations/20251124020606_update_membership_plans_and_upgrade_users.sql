/*
  # Update Membership Plans and Upgrade All Users to Lifetime Premium

  1. Updates
    - Update Free tier features:
      * Limited Access Prompt
      * E-Learning
      * Basic Support
      * Free Group Telegram
    
    - Update Basic tier (RM49/month):
      * Unlimited Access Prompt
      * E-Learning
      * Basic Support
      * Free Group Telegram
      * Affiliate Program
      * All Features Updated
      * Cancel Anytime
    
    - Update Premium tier to Lifetime Premium (RM89 one-time):
      * Unlimited Access Prompt
      * E-Learning
      * Basic Support
      * Free Group Telegram
      * Affiliate Program
      * All Features Updated
      * Lifetime Access
    
  2. Data Migration
    - Upgrade all existing users to Lifetime Premium tier
    - Set their subscription as active with no end date (lifetime)
    
  3. Notes
    - Free tier remains free (RM0)
    - Basic tier is now RM49/month (was RM15)
    - Premium tier is now RM89 one-time payment (was RM29/month)
    - All current users get upgraded to Lifetime Premium
*/

-- Step 1: Update Free tier features and description
UPDATE membership_tiers
SET 
  description = 'Limited access to get started',
  features = '[
    "Limited Access Prompt",
    "E-Learning",
    "Basic Support",
    "Free Group Telegram"
  ]'::jsonb
WHERE slug = 'free';

-- Step 2: Update Basic tier - change price to RM49 and update features
UPDATE membership_tiers
SET 
  price_myr = 49,
  description = 'Full access for active members',
  features = '[
    "Unlimited Access Prompt",
    "E-Learning",
    "Basic Support",
    "Free Group Telegram",
    "Affiliate Program",
    "All Features Updated",
    "Cancel Anytime"
  ]'::jsonb,
  save_limit = NULL,
  upload_limit = NULL,
  storage_mb = NULL
WHERE slug = 'basic';

-- Step 3: Update Premium tier to Lifetime Premium - RM89 one-time
UPDATE membership_tiers
SET 
  name = 'Lifetime Premium',
  price_myr = 89,
  description = 'One-time payment for lifetime access',
  features = '[
    "Unlimited Access Prompt",
    "E-Learning",
    "Basic Support",
    "Free Group Telegram",
    "Affiliate Program",
    "All Features Updated",
    "Lifetime Access"
  ]'::jsonb,
  save_limit = NULL,
  upload_limit = NULL,
  storage_mb = NULL
WHERE slug = 'premium';

-- Step 4: Get the Lifetime Premium tier ID
DO $$
DECLARE
  v_premium_tier_id uuid;
BEGIN
  -- Get the premium tier ID
  SELECT id INTO v_premium_tier_id
  FROM membership_tiers
  WHERE slug = 'premium';

  -- Update all existing user subscriptions to Lifetime Premium
  UPDATE user_subscriptions
  SET 
    tier_id = v_premium_tier_id,
    status = 'active',
    subscription_ends_at = NULL,
    auto_renew = false,
    payment_method = 'lifetime',
    updated_at = now()
  WHERE status = 'active';

  -- For any users who don't have a subscription yet, create one
  INSERT INTO user_subscriptions (user_id, tier_id, status, subscription_ends_at, auto_renew, payment_method)
  SELECT 
    au.id,
    v_premium_tier_id,
    'active',
    NULL,
    false,
    'lifetime'
  FROM auth.users au
  WHERE NOT EXISTS (
    SELECT 1 FROM user_subscriptions us
    WHERE us.user_id = au.id
  );
END $$;
