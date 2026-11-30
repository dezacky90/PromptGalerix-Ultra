import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { STRIPE_PRODUCTS } from '../stripe-config';

export interface SubscriptionInfo {
  isActive: boolean;
  planName: string | null;
  priceId: string | null;
  status: string | null;
  currentPeriodEnd: number | null;
  cancelAtPeriodEnd: boolean;
}

const EMPTY_SUBSCRIPTION: SubscriptionInfo = {
  isActive: false,
  planName: null,
  priceId: null,
  status: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
};

function getPlanName(priceId: string | null): string | null {
  if (!priceId) return null;
  const product = Object.values(STRIPE_PRODUCTS).find((p) => p.priceId === priceId);
  return product?.name ?? null;
}

export function useSubscription() {
  const [subscription, setSubscription] = useState<SubscriptionInfo>(EMPTY_SUBSCRIPTION);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function fetchSubscription() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (mounted) { setSubscription(EMPTY_SUBSCRIPTION); setLoading(false); }
          return;
        }

        const { data, error } = await supabase
          .from('stripe_user_subscriptions')
          .select('subscription_status, price_id, current_period_end, cancel_at_period_end')
          .maybeSingle();

        if (error || !data) {
          if (mounted) { setSubscription(EMPTY_SUBSCRIPTION); setLoading(false); }
          return;
        }

        const isActive = data.subscription_status === 'active' || data.subscription_status === 'trialing';

        if (mounted) {
          setSubscription({
            isActive,
            planName: getPlanName(data.price_id),
            priceId: data.price_id,
            status: data.subscription_status,
            currentPeriodEnd: data.current_period_end,
            cancelAtPeriodEnd: data.cancel_at_period_end ?? false,
          });
          setLoading(false);
        }
      } catch {
        if (mounted) { setSubscription(EMPTY_SUBSCRIPTION); setLoading(false); }
      }
    }

    fetchSubscription();
    return () => { mounted = false; };
  }, []);

  return { subscription, loading };
}