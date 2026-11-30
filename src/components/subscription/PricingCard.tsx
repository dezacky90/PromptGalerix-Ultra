import React, { useState } from 'react';
import { Check, Loader2, Zap } from 'lucide-react';
import { StripeProduct } from '../../stripe-config';
import { createCheckoutSession } from '../../services/checkoutService';

interface PricingCardProps {
  product: StripeProduct;
  isCurrentPlan?: boolean;
}

export function PricingCard({ product, isCurrentPlan }: PricingCardProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckout() {
    setError(null);
    setIsLoading(true);
    try {
      const { url } = await createCheckoutSession({
        priceId: product.priceId,
        mode: product.mode,
      });
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setIsLoading(false);
    }
  }

  return (
    <div
      className={`relative flex flex-col rounded-2xl border p-8 transition-all duration-300
        ${product.highlighted
          ? 'border-violet-500/60 bg-gradient-to-b from-violet-900/40 to-indigo-900/30 shadow-2xl shadow-violet-500/20 scale-[1.02]'
          : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/8'
        }`}
    >
      {product.highlighted && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold tracking-wide uppercase
            bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-lg shadow-violet-500/30">
            <Zap className="w-3.5 h-3.5" />
            Most Popular
          </span>
        </div>
      )}

      <div className="mb-6">
        <h3 className="text-xl font-bold text-white mb-2">{product.name}</h3>
        <p className="text-sm text-white/60 leading-relaxed">{product.description}</p>
      </div>

      <div className="mb-8">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-medium text-white/50">{product.currencySymbol}</span>
          <span className="text-5xl font-black text-white tracking-tight">
            {product.price.toFixed(2)}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-white/40">per month</p>
      </div>

      <ul className="flex-1 space-y-3 mb-8">
        {product.features.map((feature) => (
          <li key={feature} className="flex items-start gap-3">
            <div className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center
              ${product.highlighted ? 'bg-violet-500/30 text-violet-300' : 'bg-white/10 text-white/50'}`}>
              <Check className="w-3 h-3" />
            </div>
            <span className="text-sm text-white/70">{feature}</span>
          </li>
        ))}
      </ul>

      {error && (
        <p className="mb-4 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {isCurrentPlan ? (
        <div className="w-full py-3 rounded-xl text-center text-sm font-semibold text-violet-300
          bg-violet-500/20 border border-violet-500/30">
          Current Plan
        </div>
      ) : (
        <button
          onClick={handleCheckout}
          disabled={isLoading}
          className={`w-full py-3 rounded-xl text-sm font-semibold transition-all duration-200
            flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed
            ${product.highlighted
              ? 'bg-gradient-to-r from-violet-500 to-indigo-500 hover:from-violet-400 hover:to-indigo-400 text-white shadow-lg shadow-violet-500/30 hover:shadow-violet-500/50'
              : 'bg-white/10 hover:bg-white/20 text-white border border-white/10 hover:border-white/20'
            }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Redirecting…
            </>
          ) : (
            `Get ${product.name}`
          )}
        </button>
      )}
    </div>
  );
}