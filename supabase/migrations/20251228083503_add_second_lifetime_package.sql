/*
  # Add Second Lifetime Package (Sold Out)

  1. New Package
    - `Lifetime Access` - RM89 one-time payment (SOLD OUT)
      * Same features as Lifetime Premium
      * Different badge/tier for exclusivity
      * Set as inactive (sold out status)
  
  2. Features
    - Unlimited Access Prompt
    - E-Learning
    - Priority Support
    - Free Group Telegram
    - Affiliate Program
    - All Features Updated
    - Lifetime Access
    - Exclusive Member Badge
  
  3. Configuration
    - Payment mode: payment (one-time)
    - Status: inactive (sold out)
    - No limits on saves, uploads, or storage
*/

-- Insert new Lifetime Access tier (sold out)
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
  stripe_payment_mode,
  stripe_price_id
) VALUES (
  'Lifetime Access',
  'lifetime',
  89,
  NULL,
  NULL,
  NULL,
  'Limited slots - Pay once, access forever',
  '[
    "Unlimited Access Prompt",
    "E-Learning",
    "Priority Support",
    "Free Group Telegram",
    "Affiliate Program",
    "All Features Updated",
    "Lifetime Access",
    "Exclusive Member Badge"
  ]'::jsonb,
  false,
  'payment',
  NULL
) ON CONFLICT (slug) DO NOTHING;
