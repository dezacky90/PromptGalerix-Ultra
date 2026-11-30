import { STRIPE_PRODUCTS } from '../stripe-config';
import { createPlanCheckout, checkoutErrorMessage } from '../lib/planCheckout';

interface CheckoutOptions {
  priceId: string;
  mode: 'subscription' | 'payment';
  successUrl?: string;
  cancelUrl?: string;
}

export async function createCheckoutSession(options: CheckoutOptions): Promise<string> {
  const plan = Object.entries(STRIPE_PRODUCTS).find(([, product]) => product.priceId === options.priceId);
  if (!plan) throw new Error('This plan is unavailable.');
  try {
    return await createPlanCheckout(plan[0], { returnTo: 'membership' });
  } catch (error) {
    throw new Error(checkoutErrorMessage(error));
  }
}
