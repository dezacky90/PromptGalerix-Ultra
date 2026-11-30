import React from 'react';
import { PricingPlans } from '../components/subscription/PricingPlans';

export function PricingPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-violet-950/10 to-gray-950">
      <PricingPlans
        title="Upgrade Your Experience"
        subtitle="Unlock the full potential of AI prompt management with a plan that fits your needs."
      />
    </div>
  );
}