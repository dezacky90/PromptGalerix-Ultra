import React, { useState } from 'react';
import { Check, Loader2, Zap, Crown } from 'lucide-react';
import type { StripeProduct } from '../../stripe-config';
import { createCheckoutSession } from '../../lib/stripe';

interface PricingCardProps {
  product: StripeProduct;
  isCurrentPlan?: boolean;
  isAuthenticated?: boolean;
  onAuthRequired?: () => void;
}

export default function PricingCard({
  product,
  isCurrentPlan,
  isAuthenticated,
  onAuthRequired,
}: PricingCardProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPremium = product.highlighted;

  async function handleSubscribe() {
    if (!isAuthenticated) {
      onAuthRequired?.();
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { url } = await createCheckoutSession(product.priceId, product.mode);
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setLoading(false);
    }
  }

  return (
    <div
      className={`relative flex flex-col rounded-2xl p-8 transition-all duration-300 ${
        isPremium
          ? 'bg-gradient-to-b from-gray-900 to-gray-950 border-2 border-amber-500/50 shadow-2xl shadow-amber-500/10 scale-[1.02]'
          : 'bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-lg hover:shadow-xl'
      }`}
    >
      {isPremium && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30">
            <Crown className="w-3.5 h-3.5" />
            Most Popular
          </span>
        </div>
      )}

      <div className="mb-6">
        <div className="flex items-center gap-2 mb-3">
          <div
            className={`p-2 rounded-xl ${
              isPremium
                ? 'bg-amber-500/20 text-amber-400'
                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
            }`}
          >
            {isPremium ? <Crown className="w-5 h-5" /> : <Zap className="w-5 h-5" />}
          </div>
          <h3
            className={`text-lg font-bold ${
              isPremium ? 'text-white' : 'text-gray-900 dark:text-white'
            }`}
          >
            {product.name}
          </h3>
        </div>
        <p
          className={`text-sm leading-relaxed ${
            isPremium ? 'text-gray-400' : 'text-gray-500 dark:text-gray-400'
          }`}
        >
          {product.description}
        </p>
      </div>

      <div className="mb-8">
        <div className="flex items-baseline gap-1">
          <span
            className={`text-sm font-medium ${
              isPremium ? 'text-gray-400' : 'text-gray-500 dark:text-gray-400'
            }`}
          >
            {product.currencySymbol}
          </span>
          <span
            className={`text-5xl font-black tracking-tight ${
              isPremium ? 'text-white' : 'text-gray-900 dark:text-white'
            }`}
          >
            {product.price.toFixed(2)}
          </span>
        </div>
        <p
          className={`text-sm mt-1 ${
            isPremium ? 'text-gray-500' : 'text-gray-400 dark:text-gray-500'
          }`}
        >
          per month
        </p>
      </div>

      <ul className="flex-1 space-y-3 mb-8">
        {product.features.map((feature) => (
          <li key={feature} className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex-shrink-0 rounded-full p-0.5 ${
                isPremium ? 'bg-amber-500/20 text-amber-400' : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
            </div>
            <span
              className={`text-sm ${
                isPremium ? 'text-gray-300' : 'text-gray-600 dark:text-gray-300'
              }`}
            >
              {feature}
            </span>
          </li>
        ))}
      </ul>

      {error && (
        <p className="text-red-500 text-xs mb-3 text-center">{error}</p>
      )}

      <button
        onClick={handleSubscribe}
        disabled={loading || isCurrentPlan}
        className={`w-full py-3.5 px-6 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed ${
          isCurrentPlan
            ? 'bg-green-500/10 text-green-600 dark:text-green-400 border border-green-500/30 cursor-default'
            : isPremium
            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-400 hover:to-orange-400 shadow-lg shadow-amber-500/25 hover:shadow-amber-500/40 hover:-translate-y-0.5 active:translate-y-0'
            : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20 hover:shadow-blue-500/30 hover:-translate-y-0.5 active:translate-y-0'
        }`}
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Redirecting…
          </>
        ) : isCurrentPlan ? (
          <>
            <Check className="w-4 h-4" />
            Current Plan
          </>
        ) : (
          'Get Started'
        )}
      </button>
    </div>
  );
}