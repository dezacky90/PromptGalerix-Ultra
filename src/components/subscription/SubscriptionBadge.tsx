import React from 'react';
import { Zap, Crown } from 'lucide-react';
import { useSubscription } from '../../hooks/useSubscription';

interface SubscriptionBadgeProps {
  userId?: string;
  compact?: boolean;
}

export default function SubscriptionBadge({ userId, compact = false }: SubscriptionBadgeProps) {
  const { loading, active, product } = useSubscription(userId);

  if (loading || !userId) return null;

  if (!active || !product) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400">
        Free
      </span>
    );
  }

  const isPremium = product.price >= 29;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
        isPremium
          ? 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30'
          : 'bg-gradient-to-r from-blue-500/20 to-cyan-500/20 text-blue-700 dark:text-blue-400 border border-blue-500/30'
      }`}
    >
      {isPremium ? <Crown className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
      {compact ? (isPremium ? 'Premium' : 'Basic') : product.name}
    </span>
  );
}