import { useEffect, useState } from 'react';
import { CreditCard, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRM } from '../lib/money';
import { copyQuotaLabel } from '../lib/copyQuota';
import { tr } from '../lib/i18n';

type Tier = { name: string; slug: string; price_myr: number; stripe_payment_mode: string | null };

/* Shows the paid plan picked on the sales page, on the register / login screens. */
export function SelectedPlanBanner({ slug, onClear }: { slug: string; onClear: () => void }) {
  const [tier, setTier] = useState<Tier | null>(null);
  useEffect(() => {
    supabase.from('membership_tiers').select('name,slug,price_myr,stripe_payment_mode').eq('slug', slug).maybeSingle()
      .then(({ data }) => setTier((data as Tier) || null));
  }, [slug]);

  const period = tier?.stripe_payment_mode === 'subscription' ? tr('/bulan') : ` ${tr('sekali bayar')}`;
  return (
    <div className="mb-6 flex items-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-3">
      <span className="w-10 h-10 rounded-xl bg-white border border-gray-200 text-gray-900 flex items-center justify-center shrink-0">
        <CreditCard size={17} strokeWidth={1.75} />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400 leading-tight mb-0.5">{tr('Pakej dipilih')}</p>
        <p className="text-sm font-semibold text-gray-900 truncate">
          {tier ? <>{tier.name} · {formatRM(tier.price_myr)}<span className="font-normal text-gray-500">{period}</span></> : slug}
        </p>
        {copyQuotaLabel(slug) && <p className="text-xs text-gray-500 truncate">{copyQuotaLabel(slug)}</p>}
      </div>
      <button type="button" onClick={onClear} aria-label={tr('Buang pakej')} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100">
        <X size={15} />
      </button>
    </div>
  );
}
