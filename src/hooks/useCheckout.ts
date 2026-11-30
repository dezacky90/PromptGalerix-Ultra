import { useState } from 'react';
import { supabase } from '../lib/supabase';

export function useCheckout() {
  const [loadingPriceId, setLoadingPriceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startCheckout = async (priceId: string, mode: 'subscription' | 'payment' = 'subscription') => {
    setLoadingPriceId(priceId);
    setError(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setError('Please sign in to continue.');
        setLoadingPriceId(null);
        return;
      }

      const successUrl = `${window.location.origin}/success?session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = `${window.location.origin}/pricing`;

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-checkout`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ priceId, mode, successUrl, cancelUrl }),
        }
      );

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err?.error || 'Failed to create checkout session.');
      }

      const { url } = await response.json();
      if (url) {
        window.location.href = url;
      } else {
        throw new Error('No checkout URL returned.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred.');
      setLoadingPriceId(null);
    }
  };

  return { startCheckout, loadingPriceId, error };
}