/*
  # Update Membership Tiers Pricing

  1. Changes
    - Update Basic tier price from RM29 to RM69/month
    - Add new Company tier for business/enterprise customers
    
  2. New Tables
    - None (updating existing membership_tiers)
    
  3. Company Tier Features
    - Designed for teams and businesses
    - Multiple user seats
    - Priority support
    - Custom branding options
    - Advanced analytics
    - API access
*/

-- Update Basic tier to RM69/month (from Stripe)
UPDATE membership_tiers
SET 
  price_myr = 69,
  description = 'Full access with premium features - Perfect for individuals'
WHERE slug = 'basic';

-- Add Company tier for business customers
INSERT INTO membership_tiers (
  name,
  slug,
  price_myr,
  save_limit,
  upload_limit,
  storage_mb,
  description,
  features,
  is_active,
  stripe_payment_mode
)
VALUES (
  'Company',
  'company',
  299,
  NULL,
  NULL,
  NULL,
  'Enterprise solution for teams and businesses',
  jsonb_build_array(
    'Everything in Basic',
    'Up to 10 Team Members',
    'Priority Support 24/7',
    'Advanced Analytics Dashboard',
    'Custom Branding Options',
    'API Access',
    'Dedicated Account Manager',
    'Custom Integration Support',
    'Team Collaboration Tools',
    'Bulk Operations',
    'White Label Options'
  ),
  true,
  'subscription'
)
ON CONFLICT (slug) DO NOTHING;