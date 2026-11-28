/*
# Restore paid checkout configuration and pending signup
1. Modified tables
- membership_tiers gains admin_only and stripe_payment_mode, required by checkout and payment preparation.
- Existing billing intervals determine recurring versus one-time checkout. Lifetime stays admin-only.
2. Account creation
- Paid-plan signups start pending, not approved. Free signup remains approved.
- No existing user accounts are removed or automatically changed.
3. Security
- Payment confirmation remains controlled by the existing server-only Stripe webhook.
- No new tables, policies, or public grants are introduced.
*/
ALTER TABLE public.membership_tiers ADD COLUMN IF NOT EXISTS admin_only boolean NOT NULL DEFAULT false;
ALTER TABLE public.membership_tiers ADD COLUMN IF NOT EXISTS stripe_payment_mode text NOT NULL DEFAULT 'payment';
UPDATE public.membership_tiers SET stripe_payment_mode = CASE WHEN billing_interval IN ('month','monthly','year','yearly') THEN 'subscription' ELSE 'payment' END;
UPDATE public.membership_tiers SET admin_only = true WHERE slug = 'lifetime';
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_paid boolean;
BEGIN
SELECT EXISTS (SELECT 1 FROM public.membership_tiers WHERE slug = NEW.raw_user_meta_data->>'selected_plan' AND price_myr > 0) INTO v_paid;
INSERT INTO public.user_profiles (id,email,full_name,phone_number,status,approved_at,rejection_reason)
VALUES (NEW.id,NEW.email,COALESCE(NEW.raw_user_meta_data->>'full_name',split_part(NEW.email,'@',1)),NEW.raw_user_meta_data->>'phone_number',CASE WHEN v_paid THEN 'pending' ELSE 'approved' END,CASE WHEN v_paid THEN NULL ELSE now() END,CASE WHEN v_paid THEN 'Payment required for selected plan' ELSE NULL END)
ON CONFLICT (id) DO NOTHING;
RETURN NEW;
END;
$$;