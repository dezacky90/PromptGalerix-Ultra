import React, { useEffect, useState } from 'react';
import { CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import { useSubscription } from '../hooks/useSubscription';

export function CheckoutSuccess() {
  const [countdown, setCountdown] = useState(5);
  const { product, loading } = useSubscription();

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timer);
          window.location.href = '/';
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-violet-50 via-white to-indigo-50 px-4">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 shadow-xl shadow-violet-200">
          <CheckCircle className="h-10 w-10 text-white" />
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-gray-900">
          You're all set!
        </h1>

        {loading ? (
          <div className="mt-4 flex items-center justify-center gap-2 text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Loading your plan…</span>
          </div>
        ) : product ? (
          <div className="mt-4">
            <p className="text-gray-500">Your subscription is now active.</p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md">
              {product.name} — {product.currencySymbol} {product.price.toFixed(2)}/mo
            </div>
          </div>
        ) : (
          <p className="mt-4 text-gray-500">
            Your payment was successful. Your subscription is being activated.
          </p>
        )}

        <p className="mt-8 text-sm text-gray-400">
          Redirecting you home in{' '}
          <span className="font-semibold text-violet-600">{countdown}</span>s…
        </p>

        <button
          onClick={() => (window.location.href = '/')}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gray-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-gray-700 active:scale-95"
        >
          Go home now
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}