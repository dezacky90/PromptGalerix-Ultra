import { useState } from 'react';
import { createCheckoutSession } from '../services/checkoutService';

export function useCheckout() {
  const [loadingPriceId, setLoadingPriceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startCheckout = async (priceId: string, mode: 'subscription' | 'payment' = 'subscription') => {
    setLoadingPriceId(priceId);
    setError(null);
    try {
      const url = await createCheckoutSession({ priceId, mode });
      window.location.assign(url);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Payment could not start. Please try again.');
      setLoadingPriceId(null);
    }
  };

  return { startCheckout, loadingPriceId, error };
}
