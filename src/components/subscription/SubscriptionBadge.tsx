import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { useSubscription } from '../../hooks/useSubscription';

type SubscriptionBadgeProps = {
  compact?: boolean;
};

export function SubscriptionBadge({ compact = false }: SubscriptionBadgeProps) {
  const { isActive, product, loading } = useSubscription();

  if (loading || !isActive || !product) return null;

  const isPremium = product.price >= 29;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
          isPremium
            ? 'bg-violet-100 text-violet-700'
            : 'bg-blue-100 text-blue-700'
        }`}
      >
        {isPremium ? <Crown className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
        {isPremium ? 'Premium' : 'Basic'}
      </span>
    );
  }

  return (
    <div
      className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ${
        isPremium
          ? 'bg-gradient-to-r from-violet-50 to-indigo-50 text-violet-700 border border-violet-100'
          : 'bg-blue-50 text-blue-700 border border-blue-100'
      }`}
    >
      {isPremium ? (
        <Crown className="h-4 w-4 text-violet-500" />
      ) : (
        <Sparkles className="h-4 w-4 text-blue-500" />
      )}
      <span>{product.name}</span>
    </div>
  );
}