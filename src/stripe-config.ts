export interface StripeProduct {
  id: string;
  priceId: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  currencySymbol: string;
  mode: 'subscription' | 'payment';
  interval: string;
  features: string[];
  popular?: boolean;
}

export const stripeProducts: StripeProduct[] = [
  {
    id: 'prod_Vi5sv8ugrFFPUl',
    priceId: 'price_1UgfgNFAVpvw1YXS9I5KTVqG',
    name: 'Basic PromptGalerix',
    description: 'Perfect for individuals getting started with AI prompts',
    price: 14.90,
    currency: 'myr',
    currencySymbol: 'MYR',
    mode: 'subscription',
    interval: 'month',
    features: [
      'Access to basic prompt library',
      'Save up to 50 prompts',
      'Standard AI model support',
      'Community access',
      'Monthly prompt updates',
    ],
  },
  {
    id: 'prod_Vi5sDRZ0TYpVP9',
    priceId: 'price_1UgfgoFAVpvw1YXShxQGRXWM',
    name: 'Premium PromptGalerix',
    description: 'Unlock the full power of AI prompts for professionals',
    price: 29.00,
    currency: 'myr',
    currencySymbol: 'MYR',
    mode: 'subscription',
    interval: 'month',
    features: [
      'Full access to premium prompt library',
      'Unlimited prompt saves',
      'All AI model support',
      'Priority community access',
      'Weekly exclusive prompts',
      'Advanced analytics',
      'Early access to new features',
    ],
    popular: true,
  },
];

export const getProductByPriceId = (priceId: string): StripeProduct | undefined =>
  stripeProducts.find((p) => p.priceId === priceId);

export const getProductById = (id: string): StripeProduct | undefined =>
  stripeProducts.find((p) => p.id === id);