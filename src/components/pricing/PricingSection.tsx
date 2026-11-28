import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { STRIPE_PRODUCTS, type StripeProduct } from '../../stripe-config';
import { useCheckout } from '../../hooks/useCheckout';
import { useSubscription } from '../../hooks/useSubscription';
import { PricingCard } from './PricingCard';

export function PricingSection() {
  const { startCheckout, loading, error } = useCheckout();
  const { product: currentProduct, loading: subLoading } = useSubscription();
  const [selectedPriceId, setSelectedPriceId] = useState<string | null>(null);

  async function handleSelect(product: StripeProduct) {
    setSelectedPriceId(product.priceId);
    await startCheckout({ priceId: product.priceId, mode: product.mode });
  }

  return (
    <section className="py-16 px-4">
      <div className="mx-auto max-w-4xl">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            Simple, transparent pricing
          </h2>
          <p className="mt-4 text-lg text-gray-500">
            Choose the plan that fits your creative workflow.
          </p>
        </div>

        {error && (
          <div className="mb-8 flex items-center gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="grid gap-8 sm:grid-cols-2 items-start">
          {STRIPE_PRODUCTS.map((product) => (
            <PricingCard
              key={product.id}
              product={product}
              isCurrentPlan={!subLoading && currentProduct?.priceId === product.priceId}
              onSelect={handleSelect}
              loading={loading && selectedPriceId === product.priceId}
            />
          ))}
        </div>

        <p className="mt-8 text-center text-xs text-gray-400">
          Prices shown in Malaysian Ringgit (MYR). Cancel anytime.
        </p>
      </div>
    </section>
  );
}