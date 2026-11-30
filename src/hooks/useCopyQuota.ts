import { useState, useCallback } from 'react';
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
  const [showLimitModal, setShowLimitModal] = useState(false);

  const checkQuota = useCallback(async (): Promise<CopyQuotaInfo | null> => {
    if (!user) return null;
    const { data, error } = await supabase.rpc('check_copy_quota');
    if (error) {
      console.error('check_copy_quota error:', error);
      return null;
    }
    const info: CopyQuotaInfo = {
      allowed: data.allowed,
      used: data.used_count,
      limit: data.limit_val,
      tier_slug: data.tier_slug,
    };
    setQuotaInfo(info);
    return info;
  }, [user]);

  /** Returns true if the copy should proceed, false if blocked (modal shown). */
  const canCopy = useCallback(async (): Promise<boolean> => {
    const info = await checkQuota();
    if (!info) return true; // can't determine → allow (server enforces anyway)
    if (!info.allowed) {
      setShowLimitModal(true);
      return false;
    }
    return true;
  }, [checkQuota]);

  return { quotaInfo, showLimitModal, setShowLimitModal, checkQuota, canCopy };
}
