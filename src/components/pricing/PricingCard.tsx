import React from 'react';
import { Check, Loader2, Zap } from 'lucide-react';
import type { StripeProduct } from '../../stripe-config';

type PricingCardProps = {
  product: StripeProduct;
  isCurrentPlan?: boolean;
  onSelect: (product: StripeProduct) => void;
  loading?: boolean;
};

export function PricingCard({ product, isCurrentPlan, onSelect, loading }: PricingCardProps) {
  return (
    <div
      className={`relative flex flex-col rounded-2xl p-8 transition-all duration-300 ${
        product.highlight
          ? 'bg-gradient-to-b from-violet-600 to-indigo-700 text-white shadow-2xl shadow-violet-500/30 scale-105'
          : 'bg-white text-gray-900 shadow-lg shadow-gray-200/60 border border-gray-100'
      }`}
    >
      {product.highlight && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-1 text-xs font-semibold text-amber-900 shadow-md">
            <Zap className="h-3 w-3" /> Most Popular
          </span>
        </div>
      )}

      <div className="mb-6">
        <h3 className={`text-lg font-semibold ${product.highlight ? 'text-white' : 'text-gray-900'}`}>
          {product.name}
        </h3>
        <p className={`mt-1 text-sm leading-relaxed ${product.highlight ? 'text-violet-200' : 'text-gray-500'}`}>
          {product.description}
        </p>
      </div>

      <div className="mb-8 flex items-end gap-1">
        <span className={`text-sm font-medium ${product.highlight ? 'text-violet-200' : 'text-gray-500'}`}>
          {product.currencySymbol}
        </span>
        <span className={`text-5xl font-bold tracking-tight ${product.highlight ? 'text-white' : 'text-gray-900'}`}>
          {product.price.toFixed(0)}
        </span>
        <span className={`mb-1 text-sm ${product.highlight ? 'text-violet-200' : 'text-gray-400'}`}>/month</span>
      </div>

      <ul className="mb-8 flex-1 space-y-3">
        {product.features.map((feature) => (
          <li key={feature} className="flex items-start gap-3">
            <Check
              className={`mt-0.5 h-4 w-4 shrink-0 ${product.highlight ? 'text-violet-200' : 'text-violet-500'}`}
            />
            <span className={`text-sm ${product.highlight ? 'text-violet-100' : 'text-gray-600'}`}>
              {feature}
            </span>
          </li>
        ))}
      </ul>

      <button
        onClick={() => onSelect(product)}
        disabled={loading || isCurrentPlan}
        className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all duration-200 disabled:cursor-not-allowed ${
          isCurrentPlan
            ? product.highlight
              ? 'bg-white/20 text-white/70'
              : 'bg-gray-100 text-gray-400'
            : product.highlight
            ? 'bg-white text-violet-700 hover:bg-violet-50 shadow-md hover:shadow-lg active:scale-95'
            : 'bg-violet-600 text-white hover:bg-violet-700 shadow-sm hover:shadow-md active:scale-95'
        }`}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Redirecting…
          </>
        ) : isCurrentPlan ? (
          'Current Plan'
        ) : (
          'Get Started'
        )}
      </button>
    </div>
  );
}