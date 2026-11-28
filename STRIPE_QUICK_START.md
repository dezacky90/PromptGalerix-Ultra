# Stripe Integration - Quick Start

## 🚀 5-Minute Setup

### 1️⃣ Create Stripe Products (2 minutes)
Go to https://dashboard.stripe.com/products

**Basic Plan:**
- Name: `Basic Membership`
- Price: `RM 29.00`
- Billing: `Monthly (Recurring)`
- Save the **Price ID** (e.g., `price_1ABC...`)

**Premium Plan:**
- Name: `Lifetime Premium`
- Price: `RM 89.00`
- Billing: `One time`
- Save the **Price ID** (e.g., `price_1XYZ...`)

---

### 2️⃣ Update Database (1 minute)
Copy your price IDs and run this in Supabase SQL Editor:

```sql
UPDATE membership_tiers
SET stripe_price_id = 'price_YOUR_BASIC_ID', stripe_payment_mode = 'subscription'
WHERE slug = 'basic';

UPDATE membership_tiers
SET stripe_price_id = 'price_YOUR_PREMIUM_ID', stripe_payment_mode = 'payment'
WHERE slug = 'premium';
```

---

### 3️⃣ Add Stripe Keys (1 minute)
Go to https://dashboard.stripe.com/apikeys

**Copy Secret Key** → Add to Supabase:
- Supabase Dashboard → Edge Functions → Secrets
- Name: `STRIPE_SECRET_KEY`
- Value: Your secret key

---

### 4️⃣ Setup Webhook (1 minute)
Go to https://dashboard.stripe.com/webhooks

- Click "Add endpoint"
- URL: `https://vjromogokhlzmdbfysvd.supabase.co/functions/v1/stripe-webhook`
- Events: `checkout.session.completed`, `customer.subscription.*`, `invoice.payment_*`
- Copy **Signing Secret** → Add to Supabase as `STRIPE_WEBHOOK_SECRET`

---

### 5️⃣ Test It! (30 seconds)
- Login to your app
- Go to Membership page
- Click "Upgrade Now"
- Use test card: `4242 4242 4242 4242`
- Done! ✅

---

## 📋 Test Mode Checklist
- [ ] Toggle to Test Mode in Stripe (top right)
- [ ] Use test mode price IDs
- [ ] Use test mode secret key (`sk_test_...`)
- [ ] Test with card `4242 4242 4242 4242`

## 🚨 Common Issues

**"Coming Soon" button?**
→ Price IDs not in database. Run Step 2.

**Payment works but tier doesn't update?**
→ Webhook not configured. Check Step 4.

**Can't start checkout?**
→ API key not set. Check Step 3.

---

## ✅ You're Done!
Users can now upgrade to paid plans. For detailed docs, see `STRIPE_SETUP.md`.

**Need help?** Check Stripe Dashboard → Webhooks → Logs for webhook errors.
