import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { getProductByPriceId, StripeProduct } from '../stripe-config';

export interface SubscriptionState {
  isLoading: boolean;
  isActive: boolean;
  product: StripeProduct | null;
  priceId: string | null;
  status: string | null;
  currentPeriodEnd: number | null;
}

export function useSubscription() {
  const [state, setState] = useState<SubscriptionState>({
    isLoading: true,
    isActive: false,
    product: null,
    priceId: null,
    status: null,
    currentPeriodEnd: null,
  });

  useEffect(() => {
    let mounted = true;

    async function fetchSubscription() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (mounted) setState((s) => ({ ...s, isLoading: false }));
          return;
        }

        const { data, error } = await supabase
          .from('stripe_user_subscriptions')
          .select('*')
          .maybeSingle();

        if (error || !data) {
          if (mounted) setState((s) => ({ ...s, isLoading: false }));
          return;
        }

        const isActive =
          data.subscription_status === 'active' ||
          data.subscription_status === 'trialing';

        const product = data.price_id ? getProductByPriceId(data.price_id) : null;

        if (mounted) {
          setState({
            isLoading: false,
            isActive,
            product: isActive ? product ?? null : null,
            priceId: data.price_id ?? null,
            status: data.subscription_status ?? null,
            currentPeriodEnd: data.current_period_end ?? null,
          });
        }
      } catch {
        if (mounted) setState((s) => ({ ...s, isLoading: false }));
      }
    }

    fetchSubscription();
    return () => { mounted = false; };
  }, []);

  return state;
}