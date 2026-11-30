import React from 'react';
import { Sparkles } from 'lucide-react';
import { PricingCard } from './PricingCard';
import { STRIPE_PRODUCTS } from '../../stripe-config';
import { useSubscription } from '../../hooks/useSubscription';

interface PricingPlansProps {
  title?: string;
  subtitle?: string;
}

export function PricingPlans({
  title = 'Choose Your Plan',
  subtitle = 'Start creating better AI prompts today.',
}: PricingPlansProps) {
  const { product: activePlan } = useSubscription();

  return (
    <section className="py-16 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest
            bg-violet-500/10 text-violet-400 border border-violet-500/20 mb-5">
            <Sparkles className="w-3.5 h-3.5" />
            Pricing
          </div>
          <h2 className="text-4xl font-black text-white mb-4 tracking-tight">{title}</h2>
          <p className="text-lg text-white/50 max-w-xl mx-auto leading-relaxed">{subtitle}</p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 items-center max-w-3xl mx-auto">
          {STRIPE_PRODUCTS.map((product) => (
            <PricingCard
              key={product.priceId}
              product={product}
              isCurrentPlan={activePlan?.priceId === product.priceId}
            />
          ))}
        </div>

        <p className="text-center text-xs text-white/30 mt-10">
          All prices in Malaysian Ringgit (MYR). Cancel anytime. No hidden fees.
        </p>
      </div>
    </section>
  );
}