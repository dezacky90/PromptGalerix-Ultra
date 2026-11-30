export const STRIPE_PRODUCTS = {
  basic: {
    id: 'prod_Vi5sv8ugrFFPUl',
    priceId: 'price_1UgfgNFAVpvw1YXS9I5KTVqG',
    name: 'Basic PromptGalerix',
    description: 'Get started with AI prompt generation and access to essential features.',
    price: 14.90,
    currency: 'MYR',
    mode: 'subscription' as const,
    features: [
      'Access to basic prompt library',
      'Up to 50 saves per month',
      'Standard AI models',
      'Community access',
    ],
  },
  premium: {
    id: 'prod_Vi5sDRZ0TYpVP9',
    priceId: 'price_1UgfgoFAVpvw1YXShxQGRXWM',
    name: 'Premium PromptGalerix',
    description: 'Unlock the full power of PromptGalerix with unlimited access and advanced features.',
    price: 29.00,
    currency: 'MYR',
    mode: 'subscription' as const,
    features: [
      'Everything in Basic',
      'Unlimited saves & uploads',
      'Premium AI models access',
      'Priority support',
      'Early access to new features',
      'Advanced analytics',
    ],
    isPopular: true,
  },
} as const;

export type StripeProductKey = keyof typeof STRIPE_PRODUCTS;