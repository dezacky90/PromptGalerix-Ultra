import React from 'react';
import { Sparkles, Crown } from 'lucide-react';
import { useSubscription } from '../../hooks/useSubscription';

interface PlanBadgeProps {
  className?: string;
  compact?: boolean;
}

export function PlanBadge({ className = '', compact = false }: PlanBadgeProps) {
  const { subscription, loading } = useSubscription();

  if (loading) {
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 animate-pulse ${className}`}>
        <span className="w-16 h-3 bg-gray-300 rounded" />
      </span>
    );
  }

  if (!subscription.isActive || !subscription.planName) return null;

  const isPremium = subscription.priceId?.includes('gfgo');

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold
        ${isPremium
          ? 'bg-gradient-to-r from-amber-100 to-yellow-100 text-amber-700 border border-amber-200'
          : 'bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-700 border border-blue-200'
        } ${className}`}
    >
      {isPremium ? <Crown className="w-3 h-3" /> : <Sparkles className="w-3 h-3" />}
      {!compact && <span>{subscription.planName}</span>}
    </span>
  );
}