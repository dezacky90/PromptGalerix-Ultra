import React, { useEffect, useState } from 'react';
import { CheckCircle, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import { useSubscription } from '../hooks/useSubscription';

export function SubscriptionSuccessPage() {
  const { isLoading, product } = useSubscription();
  const [countdown, setCountdown] = useState(8);

  useEffect(() => {
    if (isLoading) return;
    const timer = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timer);
          window.location.href = '/';
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isLoading]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-950 via-violet-950/20 to-gray-950 px-4">
      <div className="max-w-md w-full text-center">
        {isLoading ? (
          <div className="flex flex-col items-center gap-4">
            <Loader2 className="w-12 h-12 text-violet-400 animate-spin" />
            <p className="text-white/60 text-sm">Confirming your subscription…</p>
          </div>
        ) : (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Success icon */}
            <div className="relative mx-auto w-24 h-24 mb-8">
              <div className="absolute inset-0 rounded-full bg-violet-500/20 animate-ping" />
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-violet-500 to-indigo-500
                flex items-center justify-center shadow-2xl shadow-violet-500/40">
                <CheckCircle className="w-12 h-12 text-white" strokeWidth={1.5} />
              </div>
            </div>

            <div className="mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold
              bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Sparkles className="w-3 h-3" />
              Subscription Active
            </div>

            <h1 className="mt-4 text-3xl font-black text-white tracking-tight">
              You're all set!
            </h1>

            {product && (
              <p className="mt-3 text-white/60 text-base leading-relaxed">
                Welcome to{' '}
                <span className="font-bold text-violet-300">{product.name}</span>.
                Your subscription is now active.
              </p>
            )}

            <p className="mt-2 text-white/40 text-sm">
              Redirecting in {countdown}s…
            </p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href="/"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl
                  bg-gradient-to-r from-violet-500 to-indigo-500 hover:from-violet-400 hover:to-indigo-400
                  text-white font-semibold text-sm transition-all duration-200
                  shadow-lg shadow-violet-500/30 hover:shadow-violet-500/50"
              >
                Go to Dashboard
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="/pricing"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl
                  bg-white/5 hover:bg-white/10 text-white/70 hover:text-white font-semibold text-sm
                  border border-white/10 hover:border-white/20 transition-all duration-200"
              >
                View Plans
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}