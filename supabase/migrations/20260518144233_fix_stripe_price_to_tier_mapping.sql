/*
  # Fix Stripe Price to Tier Mapping

  1. Data Changes
    - Insert mappings for active Stripe price IDs to their corresponding membership tiers
    - Maps `price_1SXPl3FAVpvw1YXSNRHfjBry` to Basic tier (RM69)
    - Maps `price_1SWoZhFAVpvw1YXSUCoTHTsF` to Yearly Premium tier (RM229)

  2. Important Notes
    - These mappings enable the webhook to correctly upgrade users after payment
    - Without these mappings, payments succeed but memberships don't activate
*/

-- Insert Basic tier mapping
INSERT INTO stripe_price_to_tier (stripe_price_id, tier_id)
SELECT 'price_1SXPl3FAVpvw1YXSNRHfjBry', id
FROM membership_tiers
WHERE slug = 'basic'
ON CONFLICT (stripe_price_id) DO NOTHING;

-- Insert Yearly Premium tier mapping
INSERT INTO stripe_price_to_tier (stripe_price_id, tier_id)
SELECT 'price_1SWoZhFAVpvw1YXSUCoTHTsF', id
FROM membership_tiers
WHERE slug = 'yearly'
ON CONFLICT (stripe_price_id) DO NOTHING;
