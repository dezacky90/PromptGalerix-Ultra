import React, { useEffect, useState } from 'react';
import { CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import { useSubscription } from '../hooks/useSubscription';

export function SuccessPage() {
  const [dots, setDots] = useState('');
  const { isLoading, isActive, product } = useSubscription();

  // Animated dots while loading
  useEffect(() => {
    if (!isLoading) return;
    const interval = setInterval(() => {
      setDots((d) => (d.length >= 3 ? '' : d + '.'));
    }, 400);
    return () => clearInterval(interval);
  }, [isLoading]);

  const handleContinue = () => {
    window.location.href = '/';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-10 w-10 animate-spin text-violet-400 mx-auto mb-4" />
          <p className="text-slate-400 text-sm">Confirming your subscription{dots}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
      {/* Background glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-emerald-600/8 blur-3xl" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full bg-violet-600/10 blur-2xl" />
      </div>

      <div className="relative max-w-md w-full text-center">
        {/* Success icon */}
        <div className="flex justify-center mb-8">
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl scale-150" />
            <div className="relative flex items-center justify-center w-20 h-20 rounded-full bg-emerald-500/15 border border-emerald-500/30">
              <CheckCircle className="h-10 w-10 text-emerald-400" />
            </div>
          </div>
        </div>

        <h1 className="text-3xl font-bold text-white mb-3">
          You're all set!
        </h1>

        {isActive && product ? (
          <p className="text-slate-400 mb-2">
            Welcome to{' '}
            <span className="text-white font-semibold">{product.name}</span>.
          </p>
        ) : (
          <p className="text-slate-400 mb-2">
            Your payment was successful.
          </p>
        )}

        <p className="text-slate-500 text-sm mb-10">
          Your subscription is now active and ready to use.
        </p>

        {/* Plan details */}
        {isActive && product && (
          <div className="mb-8 rounded-xl border border-slate-700/50 bg-slate-900/60 p-5 text-left">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-slate-400">Plan</span>
              <span className="text-sm font-semibold text-white">{product.name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Billing</span>
              <span className="text-sm text-slate-300">
                {product.currencySymbol} {product.price.toFixed(2)} / {product.interval}
              </span>
            </div>
          </div>
        )}

        <button
          onClick={handleContinue}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-purple-500 px-6 py-3.5 text-sm font-semibold text-white hover:from-violet-400 hover:to-purple-400 transition-all duration-200 shadow-lg shadow-violet-500/25 active:scale-[0.98]"
        >
          Continue to App
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}