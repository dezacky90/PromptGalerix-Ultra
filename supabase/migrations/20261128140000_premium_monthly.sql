/*
  # Basic and Premium are both monthly subscriptions

  - Basic   RM14.90 / month
  - Premium RM29    / month

  stripe-checkout creates a matching monthly Stripe price automatically the next time
  someone subscribes (the old one-time Premium price no longer matches). Existing
  one-time Premium buyers keep their plan; their price stays mapped in stripe_price_to_tier.
*/
UPDATE membership_tiers SET stripe_payment_mode = 'subscription', updated_at = now() WHERE slug IN ('basic', 'premium');
