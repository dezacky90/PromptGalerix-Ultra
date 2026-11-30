import React, { useEffect, useState } from 'react';
import { CheckCircle, ArrowRight, Sparkles, Crown } from 'lucide-react';
import { useSubscription } from '../hooks/useSubscription';

export default function SuccessPage() {
  const { subscription, loading } = useSubscription();
  const [dots, setDots] = useState('');

  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => setDots((d) => (d.length < 3 ? d + '.' : '')), 500);
    return () => clearInterval(id);
  }, [loading]);

  const isPremium = subscription.priceId?.includes('gfgo');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50/30 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        {/* Success icon */}
        <div className="relative inline-flex mb-8">
          <div className="w-24 h-24 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center shadow-xl shadow-green-200">
            <CheckCircle className="w-12 h-12 text-white" strokeWidth={1.5} />
          </div>
          <span className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center shadow-md">
            {isPremium ? <Crown className="w-4 h-4 text-white" /> : <Sparkles className="w-4 h-4 text-white" />}
          </span>
        </div>

        <h1 className="text-3xl font-bold text-gray-900 mb-3 tracking-tight">
          You're all set!
        </h1>

        {loading ? (
          <p className="text-gray-400 text-base mb-8">
            Confirming your subscription{dots}
          </p>
        ) : subscription.isActive && subscription.planName ? (
          <>
            <p className="text-gray-500 text-base mb-2">
              Welcome to
            </p>
            <p className={`text-xl font-bold mb-6 ${isPremium ? 'text-indigo-600' : 'text-blue-600'}`}>
              {subscription.planName}
            </p>
            <p className="text-gray-400 text-sm mb-8 leading-relaxed">
              Your subscription is active. Enjoy all the features included in your plan.
            </p>
          </>
        ) : (
          <p className="text-gray-500 text-base mb-8">
            Your payment was successful. Your account will be updated shortly.
          </p>
        )}

        {/* CTA */}
        <a
          href="/"
          className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-gray-900 text-white font-semibold text-sm hover:bg-gray-800 transition-all hover:gap-3 shadow-lg"
        >
          Go to Dashboard
          <ArrowRight className="w-4 h-4" />
        </a>

        <p className="mt-6 text-xs text-gray-400">
          A confirmation email has been sent by Stripe.
        </p>
      </div>
    </div>
  );
}