# Basic Plan (RM69/mo) - Stripe Setup

## Quick Start Guide

The Basic plan is already configured in your database at **RM69/month**. You just need to connect it to Stripe.

## Step 1: Create Stripe Product

1. Go to [Stripe Dashboard → Products](https://dashboard.stripe.com/products)
2. Click **"+ Add Product"**
3. Fill in:
   - **Product name:** Basic Membership
   - **Description:** Full access with premium features - Perfect for individuals
   - **Pricing model:** Standard pricing
   - **Price:** RM 69.00 MYR
   - **Billing period:** Recurring every 1 month
4. Click **"Save product"**
5. **COPY THE PRICE ID** (looks like `price_xxxxxxxxxxxxx`)

## Step 2: Add Stripe Keys to Supabase

### Get Your Stripe Keys
1. Go to [Stripe Dashboard → API Keys](https://dashboard.stripe.com/apikeys)
2. Copy your **Secret key** (starts with `sk_test_` for test mode)

### Add to Supabase
1. Go to your Supabase Dashboard
2. Navigate to **Edge Functions** → **Manage Secrets**
3. Add secret:
   - **Name:** `STRIPE_SECRET_KEY`
   - **Value:** Your Stripe secret key

## Step 3: Update Database with Price ID

Run this SQL in your **Supabase SQL Editor**:

```sql
-- Update Basic tier with your Stripe price ID
UPDATE membership_tiers
SET
  stripe_price_id = 'price_YOUR_BASIC_PRICE_ID_HERE',
  stripe_payment_mode = 'subscription'
WHERE slug = 'basic';

-- Verify it worked
SELECT name, slug, price_myr, stripe_price_id, stripe_payment_mode
FROM membership_tiers
WHERE slug = 'basic';
```

**IMPORTANT:** Replace `price_YOUR_BASIC_PRICE_ID_HERE` with the actual price ID you copied from Stripe!

## Step 4: Set Up Webhook

1. Go to [Stripe Dashboard → Webhooks](https://dashboard.stripe.com/webhooks)
2. Click **"+ Add endpoint"**
3. Enter:
   - **Endpoint URL:** `https://vjromogokhlzmdbfysvd.supabase.co/functions/v1/stripe-webhook`
   - **Description:** PromptGalerix Membership Webhook
4. Click **"Select events"** and choose these events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
5. Click **"Add endpoint"**
6. **COPY THE SIGNING SECRET** (starts with `whsec_`)
7. Add to Supabase Edge Function secrets:
   - **Name:** `STRIPE_WEBHOOK_SECRET`
   - **Value:** Your webhook signing secret

## Step 5: Test It

### Use Test Cards
In test mode, use these cards:
- **Success:** `4242 4242 4242 4242`
- **Expiry:** Any future date (e.g., 12/34)
- **CVC:** Any 3 digits (e.g., 123)

### Test the Flow
1. Login to your app
2. Go to the Membership page
3. Click **"Upgrade Now"** on Basic plan
4. Complete checkout with test card
5. You should be redirected back with "Basic" membership

## Verify Database

Check if the subscription was created:

```sql
SELECT
  u.email,
  mt.name as tier_name,
  us.status,
  us.created_at
FROM user_subscriptions us
JOIN auth.users u ON u.id = us.user_id
JOIN membership_tiers mt ON mt.id = us.tier_id
WHERE mt.slug = 'basic'
ORDER BY us.created_at DESC;
```

## Current Basic Plan Features

- Unlimited Access Prompt
- E-Learning
- Basic Support
- Free Group Telegram
- My Gallerix - Create your collection
- Contributor Access - Submit prompts
- Affiliate Program - Earn commissions
- All Features Updated
- Cancel Anytime

## Troubleshooting

### Button Still Shows "COMING SOON"
**Problem:** Database not updated with Stripe price ID
**Solution:** Make sure you ran the SQL command in Step 3

### Payment Doesn't Work
**Problem:** Stripe keys not set
**Solution:** Verify both `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are set in Supabase

### User Still on Free Tier After Payment
**Problem:** Webhook not configured or failing
**Solution:** Check Stripe Dashboard → Webhooks → Look for failed events

## Going Live

When ready for production:

1. Switch Stripe to **Live Mode**
2. Create a new product with live price (RM69)
3. Get the live price ID
4. Update database with live price ID
5. Update `STRIPE_SECRET_KEY` with live key (starts with `sk_live_`)
6. Create new webhook for live mode
7. Update `STRIPE_WEBHOOK_SECRET` with live webhook secret

## Quick Checklist

- [ ] Created Stripe product (RM69/month recurring)
- [ ] Copied price ID
- [ ] Added `STRIPE_SECRET_KEY` to Supabase
- [ ] Updated database with SQL command
- [ ] Created webhook endpoint
- [ ] Added `STRIPE_WEBHOOK_SECRET` to Supabase
- [ ] Tested with test card
- [ ] Button now shows "Upgrade Now" instead of "Coming Soon"
- [ ] Payment works and user gets Basic tier

## Need Help?

Check the full setup guide: `STRIPE_SETUP.md`
