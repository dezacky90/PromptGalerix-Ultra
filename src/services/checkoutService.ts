import { supabase } from '../lib/supabase';

interface CheckoutOptions {
  priceId: string;
  mode: 'subscription' | 'payment';
  successUrl?: string;
  cancelUrl?: string;
}

export async function createCheckoutSession(options: CheckoutOptions): Promise<string> {
  const { priceId, mode, successUrl, cancelUrl } = options;

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('You must be logged in to subscribe.');

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

  const response = await fetch(`${supabaseUrl}/functions/v1/create-checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.access_token ?? supabaseAnonKey}`,
    },
    body: JSON.stringify({
      priceId,
      mode,
      successUrl: successUrl ?? `${window.location.origin}/success`,
      cancelUrl: cancelUrl ?? `${window.location.origin}/pricing`,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error?.error ?? 'Failed to create checkout session.');
  }

  const data = await response.json();
  if (!data?.url) throw new Error('No checkout URL returned.');
  return data.url;
}