# Stripe Membership Setup Guide

## Overview
This guide explains how to configure Stripe products and prices for the membership system.

## Prerequisites
- Stripe account (sign up at https://stripe.com)
- Supabase project with Edge Functions enabled
- `STRIPE_SECRET_KEY` environment variable set in Supabase
- `STRIPE_WEBHOOK_SECRET` environment variable set in Supabase

## Step 1: Create Stripe Products

Go to your Stripe Dashboard: https://dashboard.stripe.com/products

### Basic Tier (Monthly Subscription)
1. Click **"+ Add Product"**
2. **Product name:** Basic Membership
3. **Description:** Full access with premium features - Perfect for individuals
4. **Pricing model:** Standard pricing
5. **Price:** RM 69.00
6. **Billing period:** Monthly (Recurring every 1 month)
7. Click **"Save product"**
8. **COPY THE PRICE ID** (starts with `price_...`) - you'll need this!

### Lifetime Premium Tier (One-Time Payment)
1. Click **"+ Add Product"**
2. **Product name:** Lifetime Premium
3. **Description:** One-time payment for lifetime access
4. **Pricing model:** Standard pricing
5. **Price:** RM 89.00
6. **Billing period:** One time (NOT recurring)
7. Click **"Save product"**
8. **COPY THE PRICE ID** (starts with `price_...`) - you'll need this!

### Company Tier (Monthly Subscription)
1. Click **"+ Add Product"**
2. **Product name:** Company Plan
3. **Description:** Enterprise solution for teams and businesses
4. **Pricing model:** Standard pricing
5. **Price:** RM 699.00
6. **Billing period:** Monthly (Recurring every 1 month)
7. Click **"Save product"**
8. **COPY THE PRICE ID** (starts with `price_...`) - you'll need this!

### Free Tier
- No Stripe product needed
- Users automatically get free tier on signup
- Free tier never expires

## Step 2: Configure Stripe Price IDs in Database

Run this SQL in your Supabase SQL Editor:

```sql
-- Update Basic tier with your Stripe price ID (RM69/month)
UPDATE membership_tiers
SET
  stripe_price_id = 'price_YOUR_BASIC_PRICE_ID_HERE',
  stripe_payment_mode = 'subscription'
WHERE slug = 'basic';

-- Update Premium tier with your Stripe price ID (RM89 one-time)
UPDATE membership_tiers
SET
  stripe_price_id = 'price_YOUR_PREMIUM_PRICE_ID_HERE',
  stripe_payment_mode = 'payment'
WHERE slug = 'premium';

-- Update Company tier with your Stripe price ID (RM699/month)
UPDATE membership_tiers
SET
  stripe_price_id = 'price_YOUR_COMPANY_PRICE_ID_HERE',
  stripe_payment_mode = 'subscription'
WHERE slug = 'company';

-- Verify the update
SELECT name, slug, price_myr, stripe_price_id, stripe_payment_mode
FROM membership_tiers
ORDER BY price_myr;
```

**Important:** Replace `price_YOUR_BASIC_PRICE_ID_HERE` and `price_YOUR_PREMIUM_PRICE_ID_HERE` with your actual Stripe price IDs!

## Step 3: Configure Stripe Webhook

1. Go to Stripe Dashboard → **Developers** → **Webhooks**
2. Click **"+ Add endpoint"**
3. **Endpoint URL:** `https://vjromogokhlzmdbfysvd.supabase.co/functions/v1/stripe-webhook`
4. **Description:** Supabase Membership System
5. Click **"Select events"** and choose:
   - ✅ `checkout.session.completed`
   - ✅ `customer.subscription.created`
   - ✅ `customer.subscription.updated`
   - ✅ `customer.subscription.deleted`
   - ✅ `invoice.payment_succeeded`
   - ✅ `invoice.payment_failed`
6. Click **"Add endpoint"**
7. **COPY THE SIGNING SECRET** (starts with `whsec_...`)
8. Add to Supabase Edge Function secrets:
   - Go to Supabase Dashboard → Edge Functions
   - Add secret: `STRIPE_WEBHOOK_SECRET` = your webhook signing secret

## Step 4: Set Stripe Secret Key in Supabase

1. Get your Stripe Secret Key:
   - Go to Stripe Dashboard → **Developers** → **API keys**
   - Copy your **Secret key** (starts with `sk_test_...` for test mode or `sk_live_...` for live mode)

2. Add to Supabase:
   - Go to Supabase Dashboard → Edge Functions → Secrets
   - Add secret: `STRIPE_SECRET_KEY` = your stripe secret key

**IMPORTANT:** Use test mode keys first! Only switch to live mode after thorough testing.

## How It Works

### User Signup Flow
1. User registers → `handle_new_user_subscription` trigger fires
2. Free tier subscription automatically created in `user_subscriptions`
3. User can browse app with free tier limits

### Payment Flow (Basic - Monthly Subscription)
1. User visits `/membership` page
2. User clicks **"Upgrade Now"** on Basic plan
3. Frontend calls `/functions/v1/stripe-checkout` with:
   - `price_id`: Stripe price ID from database
   - `mode`: "subscription" (recurring monthly)
4. User redirected to Stripe Checkout page
5. User enters card details and completes payment
6. Stripe webhook triggers → `stripe-webhook` edge function
7. Database updated:
   - `stripe_subscriptions` table gets subscription data
   - `sync_subscription_to_membership` function runs
   - `user_subscriptions` updated to Basic tier
8. User redirected back to app with Basic tier access

### Payment Flow (Premium - One-Time Payment)
1. User visits `/membership` page
2. User clicks **"Upgrade Now"** on Lifetime Premium plan
3. Frontend calls `/functions/v1/stripe-checkout` with:
   - `price_id`: Stripe price ID from database
   - `mode`: "payment" (one-time payment)
4. User redirected to Stripe Checkout page
5. User completes one-time payment
6. Stripe webhook triggers
7. Database updated to Premium tier with lifetime access
8. User gets lifetime access immediately

### Data Flow
```
User Action → stripe-checkout → Stripe Checkout Page
                                        ↓
                                   Payment
                                        ↓
Stripe Webhook → stripe-webhook function → stripe_subscriptions
                                                    ↓
                              sync_subscription_to_membership()
                                                    ↓
                                        user_subscriptions
                                                    ↓
                                    User gets new tier access
```

## Testing with Test Mode

### 1. Enable Test Mode in Stripe
- Make sure you're in **Test mode** (toggle in top right of Stripe Dashboard)
- Use test mode API keys (starts with `sk_test_...`)
- Use test mode price IDs

### 2. Test Cards
Use these test card numbers in Stripe Checkout:

**Success:**
- `4242 4242 4242 4242` - Visa (payment succeeds)
- Any future expiry date (e.g., 12/34)
- Any 3-digit CVC (e.g., 123)
- Any postal code

**Decline:**
- `4000 0000 0000 0002` - Card declined

### 3. Test the Flow

**Test Basic Plan (Subscription):**
1. Login as a user
2. Go to `/membership` page
3. Click "Upgrade Now" on Basic plan
4. Use test card `4242 4242 4242 4242`
5. Complete checkout
6. Verify:
   - User redirected back to `/membership?success=true`
   - Membership badge shows "Basic"
   - Database updated

**Test Premium Plan (One-Time):**
1. Follow same steps but for Premium plan
2. Verify lifetime access granted

### 4. Verify Database
```sql
-- Check user subscription
SELECT
  u.email,
  mt.name as tier_name,
  us.status,
  us.subscription_ends_at,
  us.created_at
FROM user_subscriptions us
JOIN auth.users u ON u.id = us.user_id
JOIN membership_tiers mt ON mt.id = us.tier_id
ORDER BY us.created_at DESC
LIMIT 10;

-- Check Stripe data
SELECT
  ss.customer_id,
  ss.subscription_id,
  ss.status,
  sc.user_id
FROM stripe_subscriptions ss
JOIN stripe_customers sc ON sc.customer_id = ss.customer_id
ORDER BY ss.created_at DESC
LIMIT 10;
```

## Important Notes

1. **Free Tier**: Automatically assigned on signup, never expires
2. **Basic Tier**: Monthly subscription (RM69/month), recurring billing, perfect for individuals
3. **Premium Tier**: One-time payment (RM89), lifetime access, no recurring charges
4. **Company Tier**: Monthly subscription (RM699/month), enterprise solution for teams (up to 10 members)
5. **Cancellations**: Users can cancel subscriptions anytime, reverts to Free tier
6. **Price IDs**: Must be configured in database before payments work
7. **Test Mode First**: Always test thoroughly before going live

## Quick Setup Checklist

- [ ] Created Stripe products (Basic + Premium + Company)
- [ ] Copied all price IDs
- [ ] Updated database with SQL commands
- [ ] Set `STRIPE_SECRET_KEY` in Supabase
- [ ] Configured webhook endpoint
- [ ] Set `STRIPE_WEBHOOK_SECRET` in Supabase
- [ ] Tested with test card
- [ ] Verified database updated correctly
- [ ] Ready for production!

## Troubleshooting

### "Coming Soon" Button Shows Instead of "Upgrade Now"
**Problem:** Stripe price IDs not configured in database
**Solution:** Run the SQL commands in Step 2 with your actual Stripe price IDs

### Payment Completes But User Still on Free Tier
**Problem:** Webhook not firing or failing
**Solution:**
1. Check Stripe Dashboard → Developers → Webhooks → Your endpoint
2. Look for failed events (red X)
3. Click on failed event to see error
4. Verify webhook URL is correct
5. Check `STRIPE_WEBHOOK_SECRET` is set correctly

### Checkout Session Fails to Create
**Problem:** Stripe API key not set or invalid
**Solution:**
1. Verify `STRIPE_SECRET_KEY` is set in Supabase Edge Functions
2. Make sure using correct key (test vs live)
3. Check Supabase Edge Function logs for errors

### User Can't See Upgrade Button
**Problem:** User not authenticated
**Solution:** User must be logged in to see upgrade options

## Going Live (Production)

1. **Switch to Live Mode in Stripe:**
   - Toggle from Test to Live mode
   - Create new products with live prices
   - Get new live price IDs

2. **Update Database:**
   - Run SQL commands again with live price IDs

3. **Update Supabase Secrets:**
   - Replace `STRIPE_SECRET_KEY` with live key (starts with `sk_live_...`)
   - Create new webhook endpoint for live mode
   - Update `STRIPE_WEBHOOK_SECRET` with live webhook secret

4. **Test Again:**
   - Test with real card (small amount)
   - Verify everything works
   - Ready for users!

## Support & Resources

- **Stripe Dashboard:** https://dashboard.stripe.com
- **Stripe Docs:** https://stripe.com/docs
- **Supabase Docs:** https://supabase.com/docs
- **Test Cards:** https://stripe.com/docs/testing

For issues, check:
1. Supabase Edge Function logs (Supabase Dashboard → Edge Functions → Logs)
2. Stripe webhook logs (Stripe Dashboard → Developers → Webhooks)
3. Database tables: `user_subscriptions`, `stripe_subscriptions`, `stripe_customers`
