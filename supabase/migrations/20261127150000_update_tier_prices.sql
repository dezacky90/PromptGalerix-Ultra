/*
  # Update plan prices and payment modes

  - Basic: RM14.90 per month (subscription)
  - Premium: RM29 per month (subscription)

  No manual Stripe setup is needed: the stripe-checkout function creates a matching
  Stripe price automatically the first time someone buys a plan whose stored
  stripe_price_id is missing or no longer matches price_myr / payment mode.
*/
UPDATE membership_tiers
SET price_myr = 14.90, stripe_payment_mode = 'subscription', updated_at = now()
WHERE slug = 'basic';

UPDATE membership_tiers
SET price_myr = 29, stripe_payment_mode = 'subscription', updated_at = now()
WHERE slug = 'premium';
