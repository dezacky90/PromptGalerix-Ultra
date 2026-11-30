import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { getProductByPriceId, StripeProduct } from '../stripe-config';

interface SubscriptionState {
  isLoading: boolean;
  isActive: boolean;
  product: StripeProduct | null;
  status: string | null;
  priceId: string | null;
}

export function useSubscription(): SubscriptionState {
  const [state, setState] = useState<SubscriptionState>({
    isLoading: true,
    isActive: false,
    product: null,
    status: null,
    priceId: null,
  });

  useEffect(() => {
    let mounted = true;

    async function fetchSubscription() {
      try {
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          if (mounted) setState({ isLoading: false, isActive: false, product: null, status: null, priceId: null });
          return;
        }

        const { data, error } = await supabase
          .from('stripe_user_subscriptions')
          .select('subscription_status, price_id')
          .maybeSingle();

        if (error || !data) {
          if (mounted) setState({ isLoading: false, isActive: false, product: null, status: null, priceId: null });
          return;
        }

        const activeStatuses = ['active', 'trialing'];
        const isActive = activeStatuses.includes(data.subscription_status ?? '');
        const product = data.price_id ? getProductByPriceId(data.price_id) : null;

        if (mounted) {
          setState({
            isLoading: false,
            isActive,
            product: isActive ? product : null,
            status: data.subscription_status,
            priceId: data.price_id,
          });
        }
      } catch {
        if (mounted) setState({ isLoading: false, isActive: false, product: null, status: null, priceId: null });
      }
    }

    fetchSubscription();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      fetchSubscription();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return state;
}