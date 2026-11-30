export interface StripeProduct {
  id: string;
  priceId: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  currencySymbol: string;
  mode: 'subscription' | 'payment';
  features: string[];
  highlighted?: boolean;
}

export const STRIPE_PRODUCTS: StripeProduct[] = [
  {
    id: 'prod_Vi5sv8ugrFFPUl',
    priceId: 'price_1UgfgNFAVpvw1YXS9I5KTVqG',
    name: 'Basic PromptGalerix',
    description: 'Everything you need to explore and manage AI prompts.',
    price: 14.90,
    currency: 'myr',
    currencySymbol: 'MYR',
    mode: 'subscription',
    features: [
      'Access to curated prompt library',
      'Save up to 50 prompts',
      'Standard AI model support',
      'Community access',
      'Monthly prompt collections',
    ],
  },
  {
    id: 'prod_Vi5sDRZ0TYpVP9',
    priceId: 'price_1UgfgoFAVpvw1YXShxQGRXWM',
    name: 'Premium PromptGalerix',
    description: 'Unlock the full power of AI prompt management and creation.',
    price: 29.00,
    currency: 'myr',
    currencySymbol: 'MYR',
    mode: 'subscription',
    highlighted: true,
    features: [
      'Unlimited prompt library access',
      'Save & organize unlimited prompts',
      'All AI models supported',
      'Priority community support',
      'Early access to new features',
      'Contributor program access',
      'Advanced analytics dashboard',
    ],
  },
];

export function getProductByPriceId(priceId: string): StripeProduct | undefined {
  return STRIPE_PRODUCTS.find((p) => p.priceId === priceId);
}