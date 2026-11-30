/*
# Payment-first signup and immediate Free access
1. New private table
- paid_signup_checkouts records a Stripe session, a hashed browser claim secret, its tier, processing lease, and the account linked after payment. No passwords are stored.
2. Registration rules
- Paid-plan auth creation requires server-controlled payment_verified metadata. Free registrations receive an approved profile and an active Free subscription automatically.
3. Security
- Only service_role may read or mutate checkout claims. Four separate service policies are provided; browser roles have no grants. Existing accounts and memberships are preserved.
*/
CREATE TABLE IF NOT EXISTS public.paid_signup_checkouts (
 session_id text PRIMARY KEY,
 token_hash text NOT NULL,
 tier_id uuid NOT NULL REFERENCES public.membership_tiers(id),
 user_id uuid REFERENCES auth.users(id),
 processing_at timestamptz,
 completed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.paid_signup_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paid_signup_checkouts FROM anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.paid_signup_checkouts TO service_role;
DROP POLICY IF EXISTS "service_checkout_select" ON public.paid_signup_checkouts;
CREATE POLICY "service_checkout_select" ON public.paid_signup_checkouts FOR SELECT TO service_role USING (true);
DROP POLICY IF EXISTS "service_checkout_insert" ON public.paid_signup_checkouts;
CREATE POLICY "service_checkout_insert" ON public.paid_signup_checkouts FOR INSERT TO service_role WITH CHECK (true);
DROP POLICY IF EXISTS "service_checkout_update" ON public.paid_signup_checkouts;
CREATE POLICY "service_checkout_update" ON public.paid_signup_checkouts FOR UPDATE TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "service_checkout_delete" ON public.paid_signup_checkouts;
CREATE POLICY "service_checkout_delete" ON public.paid_signup_checkouts FOR DELETE TO service_role USING (true);
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_paid boolean; v_free uuid;
BEGIN
 SELECT EXISTS (SELECT 1 FROM public.membership_tiers WHERE slug=NEW.raw_user_meta_data->>'selected_plan' AND price_myr>0) INTO v_paid;
 IF v_paid AND COALESCE(NEW.raw_app_meta_data->>'payment_verified','false') <> 'true' THEN
  RAISE EXCEPTION 'Payment must be verified before paid registration';
 END IF;
 INSERT INTO public.user_profiles(id,email,full_name,phone_number,status,approved_at,rejection_reason)
 VALUES(NEW.id,NEW.email,COALESCE(NEW.raw_user_meta_data->>'full_name',split_part(NEW.email,'@',1)),NEW.raw_user_meta_data->>'phone_number',CASE WHEN v_paid THEN 'pending' ELSE 'approved' END,CASE WHEN v_paid THEN NULL ELSE now() END,CASE WHEN v_paid THEN 'Payment activation in progress' ELSE NULL END)
 ON CONFLICT(id) DO NOTHING;
 IF NOT v_paid THEN
  SELECT id INTO v_free FROM public.membership_tiers WHERE slug='free' AND price_myr=0;
  IF v_free IS NULL THEN RAISE EXCEPTION 'Free plan unavailable'; END IF;
  INSERT INTO public.user_subscriptions(user_id,tier_id,status,subscription_starts_at,auto_renew)
  VALUES(NEW.id,v_free,'active',now(),false) ON CONFLICT(user_id) DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC,anon,authenticated;
