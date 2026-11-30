import React from 'react';
import { Crown, Sparkles } from 'lucide-react';
import { useSubscription } from '../../hooks/useSubscription';

interface SubscriptionBadgeProps {
  className?: string;
  compact?: boolean;
}

export function SubscriptionBadge({ className = '', compact = false }: SubscriptionBadgeProps) {
  const { isLoading, isActive, product } = useSubscription();

  if (isLoading || !isActive || !product) return null;

  const isPremium = product.price >= 29;

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
        isPremium
          ? 'bg-gradient-to-r from-violet-500/20 to-purple-500/20 border border-violet-500/30 text-violet-300'
          : 'bg-gradient-to-r from-blue-500/20 to-cyan-500/20 border border-blue-500/30 text-blue-300'
      } ${className}`}
    >
      {isPremium ? (
        <Crown className="h-3 w-3 flex-shrink-0" />
      ) : (
        <Sparkles className="h-3 w-3 flex-shrink-0" />
      )}
      {!compact && <span>{product.name}</span>}
    </div>
  );
}