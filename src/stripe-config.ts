export type StripeMode = 'subscription' | 'payment';

export interface StripeProduct {
  id: string;
  priceId: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  currencySymbol: string;
  mode: StripeMode;
  features: string[];
  highlighted?: boolean;
}

export const STRIPE_PRODUCTS: StripeProduct[] = [
  {
    id: 'prod_Vi5sv8ugrFFPUl',
    priceId: 'price_1UgfgNFAVpvw1YXS9I5KTVqG',
    name: 'Basic PromptGalerix',
    description: 'Everything you need to get started with AI prompt management.',
    price: 14.90,
    currency: 'myr',
    currencySymbol: 'MYR',
    mode: 'subscription',
    features: [
      'Access to prompt library',
      'Save up to 50 prompts',
      'Basic AI model support',
      'Community access',
      'Monthly updates',
    ],
  },
  {
    id: 'prod_Vi5sDRZ0TYpVP9',
    priceId: 'price_1UgfgoFAVpvw1YXShxQGRXWM',
    name: 'Premium PromptGalerix',
    description: 'Unlock the full power of AI prompts with premium features.',
    price: 29.00,
    currency: 'myr',
    currencySymbol: 'MYR',
    mode: 'subscription',
    highlighted: true,
    features: [
      'Everything in Basic',
      'Unlimited prompt saves',
      'All AI model support',
      'Priority support',
      'Advanced analytics',
      'Contributor access',
      'Early feature access',
    ],
  },
];

export function getProductByPriceId(priceId: string): StripeProduct | undefined {
  return STRIPE_PRODUCTS.find((p) => p.priceId === priceId);
}