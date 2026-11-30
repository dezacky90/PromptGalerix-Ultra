import { StripeMode } from '../stripe-config';

interface CreateCheckoutOptions {
  priceId: string;
  mode: StripeMode;
  successUrl?: string;
  cancelUrl?: string;
}

interface CheckoutResult {
  url: string;
}

export async function createCheckoutSession(options: CreateCheckoutOptions): Promise<CheckoutResult> {
  const {
    priceId,
    mode,
    successUrl = `${window.location.origin}/subscription/success`,
    cancelUrl = `${window.location.origin}/pricing`,
  } = options;

  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-checkout`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ priceId, mode, successUrl, cancelUrl }),
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Checkout failed' }));
    throw new Error(error.error || 'Failed to create checkout session');
  }

  return response.json();
}