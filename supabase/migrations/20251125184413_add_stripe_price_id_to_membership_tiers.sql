/*
  # Add Stripe Price ID to Membership Tiers
  
  1. Changes
    - Add stripe_price_id column to membership_tiers table
    - Add stripe_payment_mode column (payment vs subscription)
    - Update existing tiers with placeholder price IDs
  
  2. Purpose
    - Store actual Stripe price IDs in membership tiers
    - Enable proper Stripe checkout integration
    - Support both one-time and subscription payments
*/

-- Add stripe_price_id column
ALTER TABLE membership_tiers
ADD COLUMN IF NOT EXISTS stripe_price_id text,
ADD COLUMN IF NOT EXISTS stripe_payment_mode text DEFAULT 'subscription' CHECK (stripe_payment_mode IN ('payment', 'subscription'));

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_membership_tiers_stripe_price_id 
ON membership_tiers(stripe_price_id) WHERE stripe_price_id IS NOT NULL;

-- Add comment
COMMENT ON COLUMN membership_tiers.stripe_price_id IS 'Stripe Price ID for checkout (e.g., price_1ABC123...)';
COMMENT ON COLUMN membership_tiers.stripe_payment_mode IS 'Stripe checkout mode: payment for one-time, subscription for recurring';
