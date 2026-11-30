import React, { useState } from 'react';
import { Check, Sparkles, Crown, Zap, AlertCircle } from 'lucide-react';
import { STRIPE_PRODUCTS, StripeProductKey } from '../stripe-config';
import { createCheckoutSession } from '../services/checkoutService';
import { useSubscription } from '../hooks/useSubscription';
import { PlanBadge } from '../components/subscription/PlanBadge';

export default function PricingPage() {
  const [loadingPlan, setLoadingPlan] = useState<StripeProductKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { subscription } = useSubscription();

  async function handleSubscribe(key: StripeProductKey) {
    setError(null);
    setLoadingPlan(key);
    try {
      const product = STRIPE_PRODUCTS[key];
      const url = await createCheckoutSession({
        priceId: product.priceId,
        mode: product.mode,
      });
      window.location.href = url;
    } catch (err: any) {
      setError(err?.message ?? 'Something went wrong. Please try again.');
      setLoadingPlan(null);
    }
  }

  const isCurrentPlan = (key: StripeProductKey) =>
    subscription.isActive && subscription.priceId === STRIPE_PRODUCTS[key].priceId;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50 py-16 px-4">
      {/* Header */}
      <div className="max-w-3xl mx-auto text-center mb-12">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-indigo-50 text-indigo-600 text-sm font-medium mb-6 border border-indigo-100">
          <Zap className="w-3.5 h-3.5" />
          Simple, transparent pricing
        </div>
        <h1 className="text-4xl font-bold text-gray-900 mb-4 tracking-tight">
          Choose your plan
        </h1>
        <p className="text-lg text-gray-500 max-w-xl mx-auto leading-relaxed">
          Unlock the full potential of PromptGalerix with a plan that fits your needs.
        </p>
        {subscription.isActive && (
          <div className="mt-4 inline-flex items-center gap-2 text-sm text-gray-600">
            <span>Your current plan:</span>
            <PlanBadge />
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="max-w-2xl mx-auto mb-8">
          <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        </div>
      )}

      {/* Cards */}
      <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-6">
        {(Object.entries(STRIPE_PRODUCTS) as [StripeProductKey, typeof STRIPE_PRODUCTS[StripeProductKey]][]).map(
          ([key, product]) => {
            const isPremium = key === 'premium';
            const isCurrent = isCurrentPlan(key);
            const isLoading = loadingPlan === key;

            return (
              <div
                key={key}
                className={`relative flex flex-col rounded-2xl border p-8 transition-all duration-300
                  ${isPremium
                    ? 'border-indigo-200 bg-gradient-to-b from-indigo-50/60 to-white shadow-xl shadow-indigo-100/60 scale-[1.02]'
                    : 'border-gray-200 bg-white shadow-lg hover:shadow-xl hover:-translate-y-0.5'
                  }`}
              >
                {isPremium && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold shadow-md">
                      <Crown className="w-3 h-3" />
                      Most Popular
                    </span>
                  </div>
                )}

                {/* Plan header */}
                <div className="mb-6">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4
                    ${isPremium ? 'bg-indigo-100' : 'bg-gray-100'}`}>
                    {isPremium
                      ? <Crown className="w-5 h-5 text-indigo-600" />
                      : <Sparkles className="w-5 h-5 text-gray-600" />
                    }
                  </div>
                  <h2 className="text-xl font-bold text-gray-900 mb-1">{product.name}</h2>
                  <p className="text-sm text-gray-500 leading-relaxed">{product.description}</p>
                </div>

                {/* Price */}
                <div className="mb-7">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-medium text-gray-500 mr-0.5">{product.currency}</span>
                    <span className="text-5xl font-extrabold text-gray-900 tracking-tight">
                      {product.price.toFixed(2)}
                    </span>
                    <span className="text-sm text-gray-400 font-medium">/month</span>
                  </div>
                </div>

                {/* Features */}
                <ul className="space-y-3 mb-8 flex-1">
                  {product.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <span className={`mt-0.5 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center
                        ${isPremium ? 'bg-indigo-100' : 'bg-green-50'}`}>
                        <Check className={`w-3 h-3 ${isPremium ? 'text-indigo-600' : 'text-green-600'}`} />
                      </span>
                      <span className="text-sm text-gray-600">{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* CTA */}
                <button
                  onClick={() => !isCurrent && handleSubscribe(key)}
                  disabled={isLoading || !!loadingPlan || isCurrent}
                  className={`w-full py-3.5 px-6 rounded-xl font-semibold text-sm transition-all duration-200
                    focus:outline-none focus:ring-2 focus:ring-offset-2
                    ${isCurrent
                      ? 'bg-green-50 text-green-700 border border-green-200 cursor-default'
                      : isPremium
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:from-indigo-700 hover:to-violet-700 shadow-md hover:shadow-lg focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed'
                        : 'bg-gray-900 text-white hover:bg-gray-800 focus:ring-gray-900 disabled:opacity-60 disabled:cursor-not-allowed'
                    }`}
                >
                  {isCurrent ? (
                    <span className="flex items-center justify-center gap-2">
                      <Check className="w-4 h-4" />
                      Current Plan
                    </span>
                  ) : isLoading ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Redirecting…
                    </span>
                  ) : (
                    `Get ${product.name.split(' ')[0]}`
                  )}
                </button>
              </div>
            );
          }
        )}
      </div>

      {/* Footer note */}
      <p className="text-center text-xs text-gray-400 mt-10">
        Secure payment via Stripe · Cancel anytime · Prices in Malaysian Ringgit (MYR)
      </p>
    </div>
  );
}