import { useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export interface CopyQuotaInfo {
  allowed: boolean;
  used: number;
  limit: number | null; // null = unlimited
  tier_slug: string;
}

export function useCopyQuota() {
  const { user } = useAuth();
  const [quotaInfo, setQuotaInfo] = useState<CopyQuotaInfo | null>(null);
  const cacheRef = useRef<CopyQuotaInfo | null>(null);
  const [showLimitModal, setShowLimitModal] = useState(false);

  const checkQuota = useCallback(async (force = false): Promise<CopyQuotaInfo | null> => {
    if (!user) return null;
    // Serve the cached value so repeat copies don't wait on the network
    if (!force && cacheRef.current) return cacheRef.current;
    const { data, error } = await supabase.rpc('check_copy_quota');
    if (error) {
      console.error('check_copy_quota error:', error);
      return cacheRef.current;
    }
    const info: CopyQuotaInfo = {
      allowed: data.allowed,
      used: data.used_count,
      limit: data.limit_val,
      tier_slug: data.tier_slug,
    };
    cacheRef.current = info;
    setQuotaInfo(info);
    return info;
  }, [user]);

  // Pre-warm the quota cache in the background so the first copy is instant too
  useEffect(() => {
    if (user) void checkQuota();
  }, [user, checkQuota]);

  /** Synchronous check against the cached quota — true only when we KNOW the user is over. */
  const isBlockedCached = useCallback((): boolean => {
    return !!cacheRef.current && !cacheRef.current.allowed;
  }, []);

  /** Returns true if the copy should proceed, false if blocked (modal shown). */
  const canCopy = useCallback(async (): Promise<boolean> => {
    const info = await checkQuota(true);
    if (!info) return true; // can't determine → allow (server enforces anyway)
    if (!info.allowed) {
      setShowLimitModal(true);
      return false;
    }
    return true;
  }, [checkQuota]);

  return { quotaInfo, showLimitModal, setShowLimitModal, checkQuota, canCopy, isBlockedCached };
}
