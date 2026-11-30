import React, { useEffect, useState } from 'react';
import { CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { getProductByPriceId } from '../stripe-config';
import type { StripeProduct } from '../stripe-config';

export default function SuccessPage() {
  const [product, setProduct] = useState<StripeProduct | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchPlan() {
      try {
        const { data } = await supabase
          .from('stripe_user_subscriptions')
          .select('price_id, subscription_status')
          .maybeSingle();

        if (data?.price_id) {
          const found = getProductByPriceId(data.price_id);
          if (found) setProduct(found);
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    }

    // Small delay to allow webhook to process
    const timer = setTimeout(fetchPlan, 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        {/* Animated success ring */}
        <div className="relative inline-flex mb-8">
          <div className="absolute inset-0 rounded-full bg-green-400/20 animate-ping" />
          <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center shadow-2xl shadow-green-500/30">
            <CheckCircle2 className="w-12 h-12 text-white" strokeWidth={1.5} />
          </div>
        </div>

        <h1 className="text-3xl font-black text-gray-900 dark:text-white mb-3 tracking-tight">
          Payment Successful!
        </h1>

        {loading ? (
          <p className="text-gray-500 dark:text-gray-400 mb-8">Confirming your subscription…</p>
        ) : product ? (
          <>
            <p className="text-gray-500 dark:text-gray-400 mb-2">
              You're now subscribed to
            </p>
            <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/50 border border-blue-200 dark:border-blue-800 mb-8">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span className="font-bold text-blue-700 dark:text-blue-300">{product.name}</span>
              <span className="text-blue-500 dark:text-blue-500 text-sm">
                {product.currencySymbol} {product.price.toFixed(2)}/mo
              </span>
            </div>
          </>
        ) : (
          <p className="text-gray-500 dark:text-gray-400 mb-8">
            Your subscription is now active. Welcome aboard!
          </p>
        )}

        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 p-6 mb-8 shadow-sm text-left space-y-3">
          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">What's next?</p>
          {[
            'Explore the full prompt library',
            'Save and organize your favorites',
            'Access premium AI models',
          ].map((item) => (
            <div key={item} className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 className="w-3 h-3 text-green-600 dark:text-green-400" />
              </div>
              <span className="text-sm text-gray-600 dark:text-gray-400">{item}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-all duration-200 hover:-translate-y-0.5 shadow-lg shadow-blue-500/20"
          >
            Go to Dashboard
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/pricing"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-semibold text-sm transition-all duration-200"
          >
            View Plans
          </Link>
        </div>
      </div>
    </div>
  );
}