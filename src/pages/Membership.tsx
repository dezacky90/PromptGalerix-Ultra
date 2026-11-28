import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Crown, Check, Loader2, ArrowLeft, Clock, RefreshCw, Sparkles, X, Zap, Star, ArrowRight, Shield, Infinity, Copy } from 'lucide-react';

import { tr, trf } from '../lib/i18n';
import { COPY_QUOTA, copyQuotaLabel } from '../lib/copyQuota';
import { formatRM } from '../lib/money';
import { PLAN_FEATURES } from '../lib/planFeatures';
import { createPlanCheckout, setPendingPlan, clearPendingPlan } from '../lib/planCheckout';
interface MembershipTier {
  id: string;
  name: string;
  slug: string;
  price_myr: number;
  save_limit: number | null;
  upload_limit: number | null;
  storage_mb: number | null;
  description: string;
  features: string[];
  is_active: boolean;
  stripe_price_id: string | null;
  stripe_payment_mode: 'payment' | 'subscription';
  display_order: number;
  is_sold_out: boolean;
}

interface UserSubscription {
  tier_name: string;
  tier_slug: string;
  status: string;
}

interface CountdownSettings {
  id: string;
  target_date: string;
  is_active: boolean;
  title: string;
  description: string;
  button_text: string;
  button_url: string;
}

function UpgradeSuccessModal({
  tier,
  onClose,
}: {
  tier: UserSubscription | null;
  onClose: () => void;
}) {
  const tierName = tier?.tier_name ?? 'Premium';
  const tierSlug = tier?.tier_slug ?? '';
  const isLifetime = tierSlug === 'lifetime' || tierSlug.includes('lifetime') || tierSlug === 'premium';
  const isYearly = tierSlug === 'yearly';
  const isCompany = tierSlug === 'company';
  const isBasic = tierSlug === 'basic';

  const gradientClass = isYearly
    ? 'from-amber-500 to-orange-500'
    : isCompany
    ? 'from-emerald-500 to-teal-500'
    : isLifetime
    ? 'from-red-500 to-rose-600'
    : isBasic
    ? 'from-blue-500 to-cyan-500'
    : 'from-blue-500 to-cyan-500';

  const shadowClass = isYearly
    ? 'shadow-amber-500/40'
    : isCompany
    ? 'shadow-emerald-500/40'
    : isLifetime
    ? 'shadow-red-500/40'
    : isBasic
    ? 'shadow-blue-500/40'
    : 'shadow-blue-500/40';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-gradient-to-br from-slate-900 via-slate-900 to-black rounded-3xl overflow-hidden shadow-2xl w-full max-w-sm animate-scale-in">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className={`absolute -top-20 -right-20 w-64 h-64 bg-gradient-to-br ${gradientClass} opacity-10 rounded-full blur-3xl`} />
          <div className={`absolute -bottom-20 -left-20 w-64 h-64 bg-gradient-to-br ${gradientClass} opacity-10 rounded-full blur-3xl`} />
        </div>

        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 w-8 h-8 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center transition-colors"
        >
          <X size={14} className="text-white" />
        </button>

        <div className="relative p-7 text-center">
          <div className="relative w-24 h-24 mx-auto mb-5">
            <div className={`w-24 h-24 rounded-3xl bg-gradient-to-br ${gradientClass} flex items-center justify-center shadow-2xl ${shadowClass} rotate-3`}>
              <Crown size={44} className="text-white" strokeWidth={1.5} />
            </div>
            <div className="absolute -top-1 -right-1 w-8 h-8 bg-emerald-500 rounded-full flex items-center justify-center shadow-lg">
              <Check size={16} className="text-white" strokeWidth={3} />
            </div>
          </div>

          <div className={`inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r ${gradientClass} rounded-full text-white text-xs font-bold uppercase tracking-wider mb-3 shadow-lg`}>
            <Sparkles size={11} />
            {tr('Upgrade Berjaya!')}
          </div>

          <h2 className="text-2xl font-extrabold text-white mb-2 leading-tight">
            {tr('Selamat Datang ke')}<br />
            <span className={`bg-gradient-to-r ${gradientClass} bg-clip-text text-transparent`}>
              {tierName}
            </span>
          </h2>

          <p className="text-slate-400 text-sm mb-6 leading-relaxed">
            {tr('Akaun anda telah berjaya dinaik taraf ke pakej')} <span className="text-white font-semibold">{tierName}</span>{tr('. Semua ciri premium kini aktif dan sedia digunakan.')}
          </p>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 mb-5 text-left space-y-2.5">
            <div className="flex items-center gap-2.5 text-sm">
              <div className={`w-5 h-5 rounded-full bg-gradient-to-br ${gradientClass} flex items-center justify-center flex-shrink-0`}>
                <Check size={11} className="text-white" strokeWidth={3} />
              </div>
              <span className="text-white font-medium">{tr('Pakej diaktifkan:')} <span className={`bg-gradient-to-r ${gradientClass} bg-clip-text text-transparent font-bold`}>{tierName}</span></span>
            </div>
            <div className="flex items-center gap-2.5 text-sm">
              <div className={`w-5 h-5 rounded-full bg-gradient-to-br ${gradientClass} flex items-center justify-center flex-shrink-0`}>
                <Zap size={11} className="text-white" strokeWidth={3} />
              </div>
              <span className="text-slate-300">{tr('Semua ciri premium diaktifkan')}</span>
            </div>
            <div className="flex items-center gap-2.5 text-sm">
              <div className={`w-5 h-5 rounded-full bg-gradient-to-br ${gradientClass} flex items-center justify-center flex-shrink-0`}>
                <Star size={11} className="text-white" strokeWidth={3} />
              </div>
              <span className="text-slate-300">{tr('Status:')} <span className="text-emerald-400 font-semibold">{tr('Aktif')}</span></span>
            </div>
          </div>

          <button
            onClick={onClose}
            className={`w-full py-3.5 bg-gradient-to-r ${gradientClass} text-white font-bold rounded-2xl shadow-xl ${shadowClass} hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] transition duration-200`}
          >
            {tr('Mula Guna Sekarang')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Membership() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [currentSubscription, setCurrentSubscription] = useState<UserSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [upgrading, setUpgrading] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  const [countdown, setCountdown] = useState<CountdownSettings | null>(null);
  const [showUpgradeSuccess, setShowUpgradeSuccess] = useState(false);
  const [purchasedTier, setPurchasedTier] = useState<UserSubscription | null>(null);

  useEffect(() => {
    loadMembershipData();
    loadCountdownSettings();

    const success = searchParams.get('success');
    const canceled = searchParams.get('canceled');
    const tierSlug = searchParams.get('tier_slug');
    const tierName = searchParams.get('tier_name');

    if (success === 'true') {
      setSearchParams({});
      setShowUpgradeSuccess(false);
      setPurchasedTier(null);

      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts++;
        const subscription = await loadMembershipData();
        const paymentConfirmed = subscription && (subscription.status === 'active' || subscription.status === 'trialing');
        const correctTier = !tierSlug || subscription?.tier_slug === tierSlug;

        if (paymentConfirmed && correctTier) {
          clearInterval(pollInterval);
          setPurchasedTier(subscription);
          setShowUpgradeSuccess(true);
        } else if (attempts >= 15) {
          clearInterval(pollInterval);
        }
      }, 2000);

      return () => clearInterval(pollInterval);
    } else if (canceled === 'true') {
      setSearchParams({});
    }

    const countdownChannel = supabase
      .channel('countdown-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'countdown_settings'
        },
        () => {
          loadCountdownSettings();
        }
      )
      .subscribe();

    const subscriptionChannel = supabase
      .channel('subscription-changes')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_subscriptions'
        },
        async () => {
          await loadMembershipData();
        }
      )
      .subscribe();

    const handleFocus = () => {
      loadMembershipData();
    };

    window.addEventListener('focus', handleFocus);

    return () => {
      supabase.removeChannel(countdownChannel);
      supabase.removeChannel(subscriptionChannel);
      window.removeEventListener('focus', handleFocus);
    };
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!countdown?.target_date) return;

    const targetDate = new Date(countdown.target_date).getTime();

    const updateTimer = () => {
      const now = new Date().getTime();
      const difference = targetDate - now;

      if (difference > 0) {
        setTimeLeft({
          days: Math.floor(difference / (1000 * 60 * 60 * 24)),
          hours: Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          minutes: Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60)),
          seconds: Math.floor((difference % (1000 * 60)) / 1000)
        });
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);

    return () => clearInterval(timer);
  }, [countdown]);

  async function loadCountdownSettings() {
    const { data } = await supabase
      .from('countdown_settings')
      .select('*')
      .eq('is_active', true)
      .single();

    if (data) {
      setCountdown(data);
    }
  }

  async function loadMembershipData(): Promise<UserSubscription | null> {
    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        navigate('/login');
        return null;
      }

      const [tiersResult, subscriptionResult] = await Promise.all([
        supabase
          .from('membership_tiers')
          .select('*')
          .order('display_order', { ascending: true }),
        supabase.rpc('get_user_tier', { p_user_id: user.id })
      ]);

      if (tiersResult.data) {
        // Admin-only plans (Lifetime) are given by an admin, never sold here
        setTiers(tiersResult.data.filter((t: MembershipTier & { admin_only?: boolean }) => !t.admin_only && t.slug !== 'lifetime'));
      }

      const subscription = subscriptionResult.data && subscriptionResult.data.length > 0
        ? subscriptionResult.data[0] as UserSubscription
        : null;
      setCurrentSubscription(subscription);
      return subscription;
    } catch (error) {
      console.error('Error loading membership data:', error);
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    await loadMembershipData();
  }

  async function handleUpgrade(tier: MembershipTier) {
    if (tier.slug === 'free') return;
    setUpgrading(tier.id);
    try {
      const url = await createPlanCheckout(tier.slug, { returnTo: 'membership', tierName: tier.name });
      clearPendingPlan();
      window.location.href = url;
    } catch (error: any) {
      if (error?.message === 'NOT_SIGNED_IN') {
        setPendingPlan(tier.slug);
        navigate(`/login?plan=${encodeURIComponent(tier.slug)}`);
        return;
      }
      console.error('Error starting checkout:', error);
      alert(tr('Failed to start checkout. Please try again.'));
    } finally {
      setUpgrading(null);
    }
  }

  // Arrived from login with a plan chosen on the sales page: start checkout once.
  const autoCheckoutDone = useRef(false);
  useEffect(() => {
    const slug = searchParams.get('checkout');
    if (!slug || autoCheckoutDone.current || tiers.length === 0) return;
    autoCheckoutDone.current = true;
    const tier = tiers.find((t) => t.slug === slug);
    const alreadyOnIt = currentSubscription?.tier_slug === slug;
    if (tier && !alreadyOnIt && !tier.is_sold_out) handleUpgrade(tier);
    else clearPendingPlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiers, searchParams]);



  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-gray-400 animate-spin" />
      </div>
    );
  }

  const visibleTiers = tiers.filter((t) => t.slug !== 'company' && t.slug !== 'lifetime');

  return (
    <div className="min-h-screen bg-gray-50 pb-24 lg:pb-10">
      {showUpgradeSuccess && (
        <UpgradeSuccessModal
          tier={purchasedTier || currentSubscription}
          onClose={() => {
            setShowUpgradeSuccess(false);
            setPurchasedTier(null);
          }}
        />
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-8">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 h-9 px-3 -ml-3 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> {tr('Kembali')}
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} /> {tr('Muat semula')}
          </button>
        </div>

        {/* Heading */}
        <div className="text-center mb-8 sm:mb-10">
          <h1 className="text-2xl sm:text-3xl font-semibold text-gray-900 tracking-tight mb-2">{tr('Pilih pakej anda')}</h1>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            {tr('Mula secara percuma dan naik taraf bila-bila masa untuk buka semua akses premium.')}
          </p>
          {currentSubscription && (
            <span className="mt-4 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium">
              <Check size={13} strokeWidth={2.5} /> {tr('Pakej aktif')}: {currentSubscription.tier_name}
            </span>
          )}
        </div>

        {/* Limited offer */}
        {countdown && countdown.is_active && (
          <div className="mb-8 rounded-2xl bg-white border border-gray-100 p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-5">
            <div className="flex-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 rounded-full px-2.5 py-1 mb-3">
                <Clock size={12} /> {tr('Tawaran terhad')}
              </span>
              <h2 className="text-lg font-semibold text-gray-900 mb-1">{countdown.title}</h2>
              <p className="text-sm text-gray-500">{countdown.description}</p>
            </div>
            <div className="flex items-center gap-2">
              {[
                { value: timeLeft.days, label: tr('hari') },
                { value: timeLeft.hours, label: tr('jam') },
                { value: timeLeft.minutes, label: 'min' },
                { value: timeLeft.seconds, label: tr('saat') },
              ].map((item) => (
                <div key={item.label} className="text-center">
                  <div className="w-12 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-lg font-semibold text-gray-900 tabular-nums">
                    {String(item.value).padStart(2, '0')}
                  </div>
                  <div className="text-[10px] text-gray-400 mt-1">{item.label}</div>
                </div>
              ))}
            </div>
            <a
              href={countdown.button_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
            >
              {countdown.button_text} <ArrowRight size={14} />
            </a>
          </div>
        )}

        {/* Plans */}
        <div className={`grid grid-cols-1 gap-4 max-w-5xl mx-auto ${visibleTiers.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2 max-w-3xl'}`}>
          {visibleTiers.map((tier) => {
            const isCurrentTier = currentSubscription?.tier_slug === tier.slug;
            const isFree = tier.slug === 'free';
            const isYearly = tier.slug === 'yearly';
            const isPremium = tier.slug === 'premium' || tier.slug === 'lifetime';
            const isSoldOut = tier.is_sold_out;
            const featured = isYearly || (!visibleTiers.some((t) => t.slug === 'yearly') && tier.display_order === Math.max(...visibleTiers.map((t) => t.display_order)) && !isFree);
            const Icon = isFree ? Crown : isYearly ? Sparkles : isPremium ? Crown : Zap;

            return (
              <div
                key={tier.id}
                className={`relative flex flex-col rounded-2xl bg-white p-5 sm:p-6 transition-shadow ${
                  featured ? 'border-2 border-gray-900 shadow-sm' : 'border border-gray-100 hover:shadow-sm'
                }`}
              >
                <div className="flex items-center gap-2.5 mb-4">
                  <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${isFree ? 'bg-gray-100 text-gray-600' : 'bg-amber-50 text-amber-600'}`}>
                    <Icon size={17} strokeWidth={1.75} />
                  </span>
                  <span className="text-sm font-semibold text-gray-900">{tier.name}</span>
                  {(featured || isSoldOut || isCurrentTier) && (
                    <span className={`ml-auto inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                      isSoldOut ? 'bg-red-50 text-red-600 border border-red-100'
                      : isCurrentTier ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-gray-900 text-white'
                    }`}>
                      {isSoldOut ? tr('Habis dijual') : isCurrentTier ? <><Check size={11} strokeWidth={3} /> {tr('Pakej anda')}</> : <><Star size={11} fill="currentColor" /> {tr('Popular')}</>}
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-1 mb-1">
                  <span className="text-3xl font-semibold text-gray-900 tracking-tight">{formatRM(tier.price_myr)}</span>
                  {!isFree && isYearly && <span className="text-sm text-gray-400">{tr('/tahun')}</span>}
                  {!isFree && !isYearly && (tier.stripe_payment_mode === 'payment' && tier.slug === 'lifetime'
                    ? <span className="text-sm text-gray-400">{tr('sekali bayar')}</span>
                    : <span className="text-sm text-gray-400">{tr('/bulan')}</span>)}
                </div>
                <p className="text-[13px] text-gray-500 mb-5 min-h-[20px]">
                  {isFree ? tr('Percuma selamanya') : isYearly ? tr('Jimat sehingga 40%') : tr(tier.description)}
                </p>

                {copyQuotaLabel(tier.slug) && (
                  <div className="flex items-center gap-2.5 rounded-xl px-3.5 h-11 mb-5 bg-gray-50 border border-gray-100 text-sm font-semibold text-gray-900">
                    {COPY_QUOTA[tier.slug] === null ? <Infinity size={16} strokeWidth={2.5} className="text-emerald-600" /> : <Copy size={15} strokeWidth={2.25} className="text-emerald-600" />}
                    {copyQuotaLabel(tier.slug)}
                  </div>
                )}
                <ul className="space-y-2.5 mb-6 flex-1">
                  {(PLAN_FEATURES[tier.slug] || (tier.features || []).filter((f) => !/copy prompt/i.test(f)).slice(0, 5)).map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2.5 text-[13px] text-gray-700">
                      <Check size={15} className="text-emerald-500 shrink-0" strokeWidth={2.5} />
                      {tr(feature)}
                    </li>
                  ))}
                </ul>

                <button
                  onClick={() => handleUpgrade(tier)}
                  disabled={isCurrentTier || isFree || upgrading === tier.id || isSoldOut}
                  className={`w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors ${
                    isCurrentTier || isFree || isSoldOut
                      ? 'bg-gray-100 text-gray-500 cursor-default'
                      : featured
                      ? 'bg-gray-900 text-white hover:bg-gray-800'
                      : 'bg-white text-gray-900 border border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {upgrading === tier.id ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> {tr('Memproses...')}</>
                  ) : isCurrentTier ? (
                    <><Check size={15} strokeWidth={2.5} /> {tr('Pakej anda')}</>
                  ) : isFree ? (
                    tr('Pakej percuma')
                  ) : isSoldOut ? (
                    tr('Habis dijual')
                  ) : (
                    <>{tr('Upgrade sekarang')} <ArrowRight size={15} /></>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <p className="mt-10 flex items-center justify-center gap-2 text-xs text-gray-400">
          <Shield size={14} /> {tr('Pembayaran selamat melalui Stripe. Batal bila-bila masa.')}
        </p>
      </div>
    </div>
  );
}
