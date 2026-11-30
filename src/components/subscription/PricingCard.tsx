import React from 'react';
import { Check, Loader2, Sparkles } from 'lucide-react';
import { StripeProduct } from '../../stripe-config';

interface PricingCardProps {
  product: StripeProduct;
  isCurrentPlan?: boolean;
  isLoading?: boolean;
  onSubscribe: (priceId: string, mode: 'subscription' | 'payment') => void;
}

export function PricingCard({ product, isCurrentPlan, isLoading, onSubscribe }: PricingCardProps) {
  return (
    <div
      className={`relative flex flex-col rounded-2xl border transition-all duration-300 ${
        product.popular
          ? 'border-violet-500 bg-gradient-to-b from-violet-950/60 to-slate-900/80 shadow-2xl shadow-violet-500/20 scale-105'
          : 'border-slate-700/50 bg-slate-900/60 hover:border-slate-600'
      }`}
    >
      {product.popular && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          <div className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-500 to-purple-500 px-4 py-1.5 text-xs font-semibold text-white shadow-lg">
            <Sparkles className="h-3.5 w-3.5" />
            Most Popular
          </div>
        </div>
      )}

      <div className="flex flex-col flex-1 p-7">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-white mb-2">{product.name}</h3>
          <p className="text-sm text-slate-400 leading-relaxed">{product.description}</p>
        </div>

        <div className="mb-7">
          <div className="flex items-baseline gap-1">
            <span className="text-sm font-medium text-slate-400">{product.currencySymbol}</span>
            <span className="text-4xl font-bold text-white tracking-tight">
              {product.price.toFixed(2)}
            </span>
            <span className="text-slate-400 text-sm">/{product.interval}</span>
          </div>
        </div>

        <ul className="space-y-3 mb-8 flex-1">
          {product.features.map((feature) => (
            <li key={feature} className="flex items-start gap-2.5">
              <div className={`mt-0.5 flex-shrink-0 rounded-full p-0.5 ${product.popular ? 'bg-violet-500/20' : 'bg-emerald-500/20'}`}>
                <Check className={`h-3 w-3 ${product.popular ? 'text-violet-400' : 'text-emerald-400'}`} />
              </div>
              <span className="text-sm text-slate-300">{feature}</span>
            </li>
          ))}
        </ul>

        <button
          onClick={() => !isCurrentPlan && onSubscribe(product.priceId, product.mode)}
          disabled={isLoading || isCurrentPlan}
          className={`w-full flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed ${
            isCurrentPlan
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 cursor-default'
              : product.popular
              ? 'bg-gradient-to-r from-violet-500 to-purple-500 text-white hover:from-violet-400 hover:to-purple-400 shadow-lg shadow-violet-500/25 hover:shadow-violet-500/40 active:scale-[0.98]'
              : 'bg-slate-700 text-white hover:bg-slate-600 active:scale-[0.98]'
          }`}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Redirecting…
            </>
          ) : isCurrentPlan ? (
            <>
              <Check className="h-4 w-4" />
              Current Plan
            </>
          ) : (
            'Get Started'
          )}
        </button>
      </div>
    </div>
  );
}