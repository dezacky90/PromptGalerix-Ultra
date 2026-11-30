import React from 'react';
import { Zap } from 'lucide-react';
import { useSubscription } from '../../hooks/useSubscription';

interface ActivePlanBadgeProps {
  className?: string;
  compact?: boolean;
}

export function ActivePlanBadge({ className = '', compact = false }: ActivePlanBadgeProps) {
  const { isLoading, isActive, product } = useSubscription();

  if (isLoading || !isActive || !product) return null;

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold
          bg-gradient-to-r from-violet-500/20 to-indigo-500/20 text-violet-300 border border-violet-500/30 ${className}`}
      >
        <Zap className="w-3 h-3" />
        {product.name}
      </span>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium
        bg-gradient-to-r from-violet-500/20 to-indigo-500/20 text-violet-200 border border-violet-500/30 ${className}`}
    >
      <Zap className="w-4 h-4 text-violet-400" />
      <span>
        Active: <span className="font-semibold text-violet-100">{product.name}</span>
      </span>
    </div>
  );
}