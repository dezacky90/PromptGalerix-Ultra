import { Lock, Unlock, X, Loader2, Crown, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatRM } from '../lib/money';

type TierOption = { slug: string; name: string; price_myr: number; stripe_payment_mode?: string | null };

interface ContentLockConfirmModalProps {
  isOpen: boolean;
  contentTitle: string;
  currentlyLocked: boolean;
  /** Lock (or save the plan of an already locked item). requiredTier is set when showTierPicker is on. */
  onConfirm: (reason?: string, requiredTier?: string) => void;
  /** Unlock an item that is locked. Defaults to onConfirm() for older callers. */
  onUnlock?: () => void;
  onCancel: () => void;
  loading?: boolean;
  showReasonInput?: boolean;
  /** Let the admin choose which plan unlocks the item */
  showTierPicker?: boolean;
  currentTier?: string | null;
}

export function ContentLockConfirmModal({
  isOpen, contentTitle, currentlyLocked, onConfirm, onUnlock, onCancel,
  loading = false, showTierPicker = false, currentTier,
}: ContentLockConfirmModalProps) {
  const [tiers, setTiers] = useState<TierOption[]>([]);
  const [tier, setTier] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !showTierPicker) return;
    supabase.from('membership_tiers').select('*').eq('is_active', true).order('price_myr', { ascending: true }).then(({ data }) => {
      const paid = ((data as (TierOption & { admin_only?: boolean })[]) || [])
        .filter((t) => t.slug !== 'free' && t.slug !== 'lifetime' && t.slug !== 'company' && !t.admin_only);
      setTiers(paid);
      // Default: the plan already set, otherwise the biggest plan
      setTier((currentTier && paid.some((t) => t.slug === currentTier) ? currentTier : paid[paid.length - 1]?.slug) || 'premium');
    });
  }, [isOpen, showTierPicker, currentTier]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !loading) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  const unlock = () => (onUnlock ? onUnlock() : onConfirm());
  const tierIndex = tiers.findIndex((t) => t.slug === tier);
  const allowed = tierIndex >= 0 ? tiers.slice(tierIndex).map((t) => t.name) : [];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !loading && onCancel()} />
      <div className="relative w-full max-w-md rounded-2xl bg-white border border-gray-100 shadow-2xl">
        <div className="flex items-start gap-3.5 p-6 pb-4">
          <span className={`shrink-0 w-11 h-11 rounded-xl flex items-center justify-center ${currentlyLocked ? 'bg-amber-50 text-amber-600' : 'bg-gray-100 text-gray-700'}`}>
            {currentlyLocked ? <Lock size={19} /> : <Lock size={19} />}
          </span>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-semibold text-gray-900">
              {currentlyLocked ? (showTierPicker ? 'Tetapan kunci' : 'Buka kunci?') : 'Kunci kandungan'}
            </h2>
            <p className="text-sm text-gray-500 truncate">{contentTitle}</p>
          </div>
          <button onClick={onCancel} disabled={loading} aria-label="Tutup" className="shrink-0 w-8 h-8 -mr-1 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 disabled:opacity-40">
            <X size={16} />
          </button>
        </div>

        <div className="px-6">
          {showTierPicker ? (
            <>
              <p className="text-[13px] font-medium text-gray-700 mb-2">Pakej yang boleh buka</p>
              <div className="space-y-2">
                {tiers.map((t, i) => {
                  const on = tier === t.slug;
                  const label = i === 0 && tiers.length > 1 ? `${t.name} ke atas` : i === tiers.length - 1 ? `${t.name} sahaja` : `${t.name} ke atas`;
                  return (
                    <button
                      key={t.slug}
                      type="button"
                      onClick={() => setTier(t.slug)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl border text-left transition-colors ${on ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-200 hover:border-gray-300'}`}
                    >
                      <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${on ? 'border-gray-900' : 'border-gray-300'}`}>
                        {on && <span className="w-2 h-2 rounded-full bg-gray-900" />}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-gray-900">
                          {i === tiers.length - 1 && <Crown size={13} className="text-amber-500" />} {label}
                        </span>
                        <span className="block text-xs text-gray-500">
                          {formatRM(t.price_myr)}{t.stripe_payment_mode === 'subscription' ? '/bulan' : ' sekali bayar'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 rounded-xl bg-gray-50 border border-gray-100 px-3.5 py-2.5 text-[12px] text-gray-500 leading-relaxed">
                <span className="inline-flex items-center gap-1 text-gray-700 font-medium"><Check size={12} /> Boleh buka:</span>{' '}
                {[...allowed, 'Lifetime'].join(', ')}. Pengguna lain nampak ikon kunci dan butang <b className="text-gray-700">Upgrade</b> ke pakej ini.
              </div>
            </>
          ) : (
            <p className="text-sm text-gray-600 leading-relaxed">
              {currentlyLocked
                ? 'Kandungan ini akan dibuka untuk semua pengguna.'
                : 'Hanya ahli berbayar boleh buka kandungan ini. Pengguna lain nampak ikon kunci.'}
            </p>
          )}
        </div>

        <div className="flex gap-2.5 p-6 pt-5">
          {currentlyLocked ? (
            <>
              <button type="button" onClick={unlock} disabled={loading} className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                <Unlock size={15} /> Buka kunci
              </button>
              {showTierPicker && (
                <button type="button" onClick={() => onConfirm(undefined, tier)} disabled={loading || !tier || tier === currentTier} className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 disabled:opacity-40">
                  {loading && <Loader2 size={15} className="animate-spin" />} Simpan
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={onCancel} disabled={loading} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40">Batal</button>
              <button type="button" onClick={() => onConfirm(undefined, showTierPicker ? tier : undefined)} disabled={loading || (showTierPicker && !tier)} className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800 disabled:opacity-40">
                {loading ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />} Kunci
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
