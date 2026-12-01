import { useState, useCallback, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export interface CopyQuotaInfo {
  allowed: boolean;
  used: number;
  limit: number | null; // null = unlimited
  tier_slug: string;
}

const QUOTA_CACHE_MS = 30_000;
let cachedUserId: string | null = null;
let cachedQuota: CopyQuotaInfo | null = null;
let cachedAt = 0;
let quotaRequest: Promise<CopyQuotaInfo | null> | null = null;
let quotaRequestUserId: string | null = null;

async function fetchQuota(userId: string): Promise<CopyQuotaInfo | null> {
  if (quotaRequest && quotaRequestUserId === userId) return quotaRequest;

  quotaRequestUserId = userId;
  quotaRequest = supabase.rpc('check_copy_quota').then(({ data, error }) => {
    if (error || !data) {
      if (error) console.error('check_copy_quota error:', error);
      return cachedUserId === userId ? cachedQuota : null;
    }

    const info: CopyQuotaInfo = {
      allowed: data.allowed,
      used: data.used_count,
      limit: data.limit_val,
      tier_slug: data.tier_slug,
    };
    cachedUserId = userId;
    cachedQuota = info;
    cachedAt = Date.now();
    return info;
  }).finally(() => {
    quotaRequest = null;
    quotaRequestUserId = null;
  });

  return quotaRequest;
}

export function useCopyQuota() {
  const { user } = useAuth();
  const [quotaInfo, setQuotaInfo] = useState<CopyQuotaInfo | null>(
    user?.id === cachedUserId ? cachedQuota : null
  );
  const [showLimitModal, setShowLimitModal] = useState(false);

  const checkQuota = useCallback(async (force = false): Promise<CopyQuotaInfo | null> => {
    if (!user) return null;
    if (!force && user.id === cachedUserId && cachedQuota && Date.now() - cachedAt < QUOTA_CACHE_MS) {
      setQuotaInfo(cachedQuota);
      return cachedQuota;
    }

    const info = await fetchQuota(user.id);
    if (info) setQuotaInfo(info);
    return info;
  }, [user]);

  useEffect(() => {
    if (user) void checkQuota();
  }, [user, checkQuota]);

  const isBlockedCached = useCallback((): boolean => {
    return user?.id === cachedUserId && cachedQuota !== null && !cachedQuota.allowed;
  }, [user]);

  const canCopy = useCallback(async (): Promise<boolean> => {
    const info = await checkQuota(true);
    if (!info) return true;
    if (!info.allowed) {
      setShowLimitModal(true);
      return false;
    }
    return true;
  }, [checkQuota]);

  return { quotaInfo, showLimitModal, setShowLimitModal, checkQuota, canCopy, isBlockedCached };
}
