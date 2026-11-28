/*
# Restore server-side Stripe membership synchronization
1. New table
- stripe_price_to_tier stores Stripe price identifiers and their membership tiers, preserving old price mappings.
2. Functions
- Restore recurring and one-time membership synchronization used by Stripe webhook and confirmation.
- Missing customer or price mappings fail explicitly rather than falsely approving accounts.
3. Security
- Mapping CRUD and synchronization execution are restricted to service_role.
- RLS is enabled with separate CRUD policies. Browser roles cannot activate paid memberships.
4. Data safety
- Existing users and subscriptions remain intact; subscriptions update in place by user_id.
*/
CREATE TABLE IF NOT EXISTS public.stripe_price_to_tier (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),stripe_price_id text UNIQUE NOT NULL,tier_id uuid NOT NULL REFERENCES public.membership_tiers(id),created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.stripe_price_to_tier ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.stripe_price_to_tier TO service_role;
DROP POLICY IF EXISTS "server_select_mapping" ON public.stripe_price_to_tier;
CREATE POLICY "server_select_mapping" ON public.stripe_price_to_tier FOR SELECT TO service_role USING (auth.role()='service_role');
DROP POLICY IF EXISTS "server_insert_mapping" ON public.stripe_price_to_tier;
CREATE POLICY "server_insert_mapping" ON public.stripe_price_to_tier FOR INSERT TO service_role WITH CHECK (auth.role()='service_role');
DROP POLICY IF EXISTS "server_update_mapping" ON public.stripe_price_to_tier;
CREATE POLICY "server_update_mapping" ON public.stripe_price_to_tier FOR UPDATE TO service_role USING (auth.role()='service_role') WITH CHECK (auth.role()='service_role');
DROP POLICY IF EXISTS "server_delete_mapping" ON public.stripe_price_to_tier;
CREATE POLICY "server_delete_mapping" ON public.stripe_price_to_tier FOR DELETE TO service_role USING (auth.role()='service_role');
INSERT INTO public.stripe_price_to_tier(stripe_price_id,tier_id) SELECT stripe_price_id,id FROM public.membership_tiers WHERE stripe_price_id IS NOT NULL ON CONFLICT(stripe_price_id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.sync_subscription_to_membership(p_customer_id text,p_price_id text,p_status text,p_current_period_end bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid; v_tier uuid;
BEGIN
SELECT user_id INTO v_user FROM public.stripe_customers WHERE customer_id=p_customer_id AND deleted_at IS NULL LIMIT 1;
SELECT tier_id INTO v_tier FROM public.stripe_price_to_tier WHERE stripe_price_id=p_price_id;
IF v_tier IS NULL THEN SELECT id INTO v_tier FROM public.membership_tiers WHERE stripe_price_id=p_price_id LIMIT 1; END IF;
IF v_user IS NULL OR v_tier IS NULL THEN RAISE EXCEPTION 'Payment mapping unavailable'; END IF;
INSERT INTO public.user_subscriptions(user_id,tier_id,status,subscription_starts_at,subscription_ends_at,auto_renew,payment_method,updated_at)
VALUES(v_user,v_tier,CASE WHEN p_status='active' THEN 'active' WHEN p_status='canceled' THEN 'cancelled' ELSE 'expired' END,now(),to_timestamp(p_current_period_end),p_status='active','stripe',now())
ON CONFLICT(user_id) DO UPDATE SET tier_id=EXCLUDED.tier_id,status=EXCLUDED.status,subscription_ends_at=EXCLUDED.subscription_ends_at,auto_renew=EXCLUDED.auto_renew,payment_method='stripe',updated_at=now();
END; $$;
CREATE OR REPLACE FUNCTION public.sync_one_time_payment_to_membership(p_customer_id text,p_price_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_user uuid; v_tier uuid;
BEGIN
SELECT user_id INTO v_user FROM public.stripe_customers WHERE customer_id=p_customer_id AND deleted_at IS NULL LIMIT 1;
SELECT tier_id INTO v_tier FROM public.stripe_price_to_tier WHERE stripe_price_id=p_price_id;
IF v_tier IS NULL THEN SELECT id INTO v_tier FROM public.membership_tiers WHERE stripe_price_id=p_price_id LIMIT 1; END IF;
IF v_user IS NULL OR v_tier IS NULL THEN RAISE EXCEPTION 'Payment mapping unavailable'; END IF;
INSERT INTO public.user_subscriptions(user_id,tier_id,status,subscription_starts_at,subscription_ends_at,auto_renew,payment_method,updated_at)
VALUES(v_user,v_tier,'active',now(),'2099-12-31T23:59:59Z',false,'stripe',now())
ON CONFLICT(user_id) DO UPDATE SET tier_id=EXCLUDED.tier_id,status='active',subscription_ends_at=EXCLUDED.subscription_ends_at,auto_renew=false,payment_method='stripe',updated_at=now();
END; $$;
REVOKE EXECUTE ON FUNCTION public.sync_subscription_to_membership(text,text,text,bigint) FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_one_time_payment_to_membership(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sync_subscription_to_membership(text,text,text,bigint),public.sync_one_time_payment_to_membership(text,text) TO service_role;
GRANT SELECT,INSERT,UPDATE ON public.user_subscriptions TO service_role;
