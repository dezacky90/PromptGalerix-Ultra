import React from 'react';
import { AlertCircle, Zap } from 'lucide-react';
import { stripeProducts } from '../stripe-config';
import { PricingCard } from '../components/subscription/PricingCard';
import { useCheckout } from '../hooks/useCheckout';
import { useSubscription } from '../hooks/useSubscription';

export function PricingPage() {
  const { startCheckout, loadingPriceId, error } = useCheckout();
  const { isActive, priceId: activePriceId } = useSubscription();

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="relative overflow-hidden">
        {/* Background glow */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] rounded-full bg-violet-600/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-5xl px-4 py-24 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-1.5 text-sm text-violet-300 mb-6">
              <Zap className="h-3.5 w-3.5" />
              Simple, transparent pricing
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white mb-4">
              Choose your plan
            </h1>
            <p className="text-lg text-slate-400 max-w-2xl mx-auto">
              Unlock the full potential of PromptGalerix with a plan that fits your needs.
              All plans include a 7-day free trial.
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="mb-8 max-w-md mx-auto flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {error}
            </div>
          )}

          {/* Pricing cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto items-stretch">
            {stripeProducts.map((product) => (
              <PricingCard
                key={product.id}
                product={product}
                isCurrentPlan={isActive && activePriceId === product.priceId}
                isLoading={loadingPriceId === product.priceId}
                onSubscribe={startCheckout}
              />
            ))}
          </div>

          {/* Footer note */}
          <p className="text-center text-sm text-slate-500 mt-12">
            Prices are in Malaysian Ringgit (MYR). Cancel anytime — no questions asked.
          </p>
        </div>
      </div>
    </div>
  );
}