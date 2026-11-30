import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { getProductByPriceId, type StripeProduct } from '../stripe-config';

interface SubscriptionState {
  loading: boolean;
  active: boolean;
  product: StripeProduct | null;
  status: string | null;
  priceId: string | null;
}

export function useSubscription(userId?: string) {
  const [state, setState] = useState<SubscriptionState>({
    loading: true,
    active: false,
    product: null,
    status: null,
    priceId: null,
  });

  useEffect(() => {
    if (!userId) {
      setState({ loading: false, active: false, product: null, status: null, priceId: null });
      return;
    }

    async function fetchSubscription() {
      setState((prev) => ({ ...prev, loading: true }));
      try {
        const { data, error } = await supabase
          .from('stripe_user_subscriptions')
          .select('subscription_status, price_id')
          .maybeSingle();

        if (error || !data) {
          setState({ loading: false, active: false, product: null, status: null, priceId: null });
          return;
        }

        const isActive =
          data.subscription_status === 'active' ||
          data.subscription_status === 'trialing';

        const product = data.price_id ? getProductByPriceId(data.price_id) ?? null : null;

        setState({
          loading: false,
          active: isActive,
          product,
          status: data.subscription_status,
          priceId: data.price_id,
        });
      } catch {
        setState({ loading: false, active: false, product: null, status: null, priceId: null });
      }
    }

    fetchSubscription();
  }, [userId]);

  return state;
}