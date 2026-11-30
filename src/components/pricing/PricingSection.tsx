import React from 'react';
import { Sparkles } from 'lucide-react';
import PricingCard from './PricingCard';
import { STRIPE_PRODUCTS } from '../../stripe-config';

interface PricingSectionProps {
  currentPriceId?: string | null;
  isAuthenticated?: boolean;
  onAuthRequired?: () => void;
}

export default function PricingSection({
  currentPriceId,
  isAuthenticated,
  onAuthRequired,
}: PricingSectionProps) {
  return (
    <section className="py-20 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 text-sm font-medium mb-5">
            <Sparkles className="w-4 h-4" />
            Simple, transparent pricing
          </div>
          <h2 className="text-4xl font-black text-gray-900 dark:text-white mb-4 tracking-tight">
            Choose your plan
          </h2>
          <p className="text-lg text-gray-500 dark:text-gray-400 max-w-xl mx-auto leading-relaxed">
            Unlock the full potential of AI prompt management. Cancel anytime.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8 items-center max-w-3xl mx-auto">
          {STRIPE_PRODUCTS.map((product) => (
            <PricingCard
              key={product.priceId}
              product={product}
              isCurrentPlan={currentPriceId === product.priceId}
              isAuthenticated={isAuthenticated}
              onAuthRequired={onAuthRequired}
            />
          ))}
        </div>

        <p className="text-center text-xs text-gray-400 dark:text-gray-600 mt-10">
          Prices are in Malaysian Ringgit (MYR). Subscriptions renew monthly. Cancel anytime from your account settings.
        </p>
      </div>
    </section>
  );
}