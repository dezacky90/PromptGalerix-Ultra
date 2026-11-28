import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DollarSign, Users, TrendingUp, Copy, Check,
  ArrowLeft, Gift, Target, Award, Sparkles,
  Wallet, X, AlertCircle, Clock, CheckCircle, XCircle, UserPlus, Briefcase,
  ArrowRight, Link2, MessageCircle, Send, Facebook, Linkedin,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { PremiumFeatureGuard } from '../components/PremiumFeatureGuard';

import { tr, trf, locale } from '../lib/i18n';
interface AffiliateStats {
  totalReferrals: number;
  activeReferrals: number;
  totalEarnings: number;
  pendingEarnings: number;
  paidEarnings: number;
  clickCount: number;
  minimumPayout: number;
}

interface Referral {
  id: string;
  referred_user_email: string;
  signup_completed: boolean;
  subscription_created: boolean;
  referred_user_id?: string;
  commission_amount: number;
  commission_paid: boolean;
  created_at: string;
}

interface WithdrawalRequest {
  id: string;
  amount: number;
  payment_method: string;
  status: string;
  admin_notes: string | null;
  transaction_id: string | null;
  created_at: string;
  processed_at: string | null;
}

export default function AffiliateProgram() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [stats, setStats] = useState<AffiliateStats>({
    totalReferrals: 0,
    activeReferrals: 0,
    totalEarnings: 0,
    pendingEarnings: 0,
    paidEarnings: 0,
    clickCount: 0,
    minimumPayout: 50,
  });
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [commissions, setCommissions] = useState<{ id: string; referred_user_id: string; gross_amount: number; commission_percent: number; commission_amount: number; is_renewal: boolean; created_at: string }[]>([]);
  const [commissionPercent, setCommissionPercent] = useState(20);
  const [recurring, setRecurring] = useState(true);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [showPaymentDetailsModal, setShowPaymentDetailsModal] = useState(false);
  const [showApplicationModal, setShowApplicationModal] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [hasAffiliateRole, setHasAffiliateRole] = useState(false);
  const [hasApplication, setHasApplication] = useState(false);

  const [withdrawalForm, setWithdrawalForm] = useState({
    amount: '',
    paymentMethod: 'bank_transfer',
  });

  const [paymentDetails, setPaymentDetails] = useState({
    bankName: '',
    accountNumber: '',
    accountName: '',
    paypalEmail: '',
  });

  const [applicationForm, setApplicationForm] = useState({
    reason: '',
    website: '',
    socialMedia: {
      facebook: '',
      instagram: '',
      youtube: '',
      twitter: '',
    },
    audienceSize: '',
  });

  const pctLabel = `${commissionPercent % 1 === 0 ? commissionPercent.toFixed(0) : commissionPercent.toFixed(1)}%`;
  const referralLink = profile?.referral_code
    ? `${window.location.origin}/register?ref=${profile.referral_code}`
    : '';

  useEffect(() => {
    if (user) {
      loadAffiliateData();
      loadPaymentDetails();
      checkAffiliateStatus();
    }
  }, [user]);

  async function loadAffiliateData() {
    if (!user) return;

    try {
      const [referralRes, profileRes, withdrawalRes, commissionRes, settingsRes] = await Promise.all([
        supabase
          .from('affiliate_referrals')
          .select('*')
          .eq('referrer_id', user.id),
        supabase
          .from('affiliate_profiles')
          .select('*')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('withdrawal_requests')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('affiliate_commissions')
          .select('id, referred_user_id, gross_amount, commission_percent, commission_amount, is_renewal, created_at')
          .eq('referrer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('site_settings')
          .select('affiliate_commission_percent, affiliate_commission_recurring')
          .limit(1)
          .maybeSingle(),
      ]);

      if (settingsRes.data) {
        const pct = parseFloat(settingsRes.data.affiliate_commission_percent ?? '20');
        if (!Number.isNaN(pct) && pct > 0) setCommissionPercent(pct);
        if (typeof settingsRes.data.affiliate_commission_recurring === 'boolean') setRecurring(settingsRes.data.affiliate_commission_recurring);
      }
      if (commissionRes.data) setCommissions(commissionRes.data);

      if (referralRes.data) {
        const totalReferrals = referralRes.data.length;
        const activeReferrals = referralRes.data.filter(r => r.subscription_created).length;
        const totalEarnings = referralRes.data
          .filter(r => r.commission_paid)
          .reduce((sum, r) => sum + parseFloat(r.commission_amount.toString()), 0);
        const pendingEarnings = referralRes.data
          .filter(r => !r.commission_paid && r.subscription_created)
          .reduce((sum, r) => sum + parseFloat(r.commission_amount.toString()), 0);
        const clickCount = referralRes.data.reduce((sum, r) => sum + (r.click_count || 0), 0);

        const referralsWithEmails = await Promise.all(
          referralRes.data.map(async (ref) => {
            const { data: userData } = await supabase
              .from('user_profiles')
              .select('email')
              .eq('id', ref.referred_user_id)
              .maybeSingle();

            return {
              ...ref,
              referred_user_email: userData?.email || 'User',
            };
          })
        );

        // Balance comes from affiliate_profiles: the webhook credits it and withdrawals draw from it
        setStats({
          totalReferrals,
          activeReferrals,
          totalEarnings: profileRes.data ? Number(profileRes.data.total_earnings || 0) : totalEarnings,
          pendingEarnings: profileRes.data ? Number(profileRes.data.pending_earnings || 0) : pendingEarnings,
          paidEarnings: Number(profileRes.data?.paid_earnings || 0),
          clickCount,
          minimumPayout: profileRes.data?.minimum_payout || 50,
        });

        setReferrals(referralsWithEmails);
      }

      if (withdrawalRes.data) {
        setWithdrawals(withdrawalRes.data);
      }
    } catch (error) {
      console.error('Error loading affiliate data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function loadPaymentDetails() {
    if (!user) return;

    const { data } = await supabase
      .from('user_profiles')
      .select('bank_name, bank_account_number, bank_account_name, paypal_email')
      .eq('id', user.id)
      .maybeSingle();

    if (data) {
      setPaymentDetails({
        bankName: data.bank_name || '',
        accountNumber: data.bank_account_number || '',
        accountName: data.bank_account_name || '',
        paypalEmail: data.paypal_email || '',
      });
    }
  }

  async function checkAffiliateStatus() {
    if (!user) return;

    try {
      const [roleRes, appRes] = await Promise.all([
        supabase
          .from('user_roles')
          .select('*')
          .eq('user_id', user.id)
          .eq('role', 'affiliate')
          .eq('is_active', true)
          .maybeSingle(),
        supabase
          .from('role_applications')
          .select('*')
          .eq('user_id', user.id)
          .eq('requested_role', 'affiliate')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      setHasAffiliateRole(!!roleRes.data);
      setHasApplication(!!appRes.data);
    } catch (err) {
      console.error('Error checking affiliate status:', err);
    }
  }

  async function submitApplication() {
    if (!user || !applicationForm.reason.trim()) return;

    setError('');
    setSubmitting(true);

    try {
      const { data, error: rpcError } = await supabase.rpc('apply_for_affiliate_role', {
        p_reason: applicationForm.reason,
        p_website: applicationForm.website || null,
        p_social_media: applicationForm.socialMedia,
        p_audience_size: applicationForm.audienceSize || null,
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || tr('Failed to submit application'));
      }

      setSuccess(tr('Application submitted successfully! We will review it within 1-2 business days.'));
      setShowApplicationModal(false);
      setApplicationForm({
        reason: '',
        website: '',
        socialMedia: { facebook: '', instagram: '', youtube: '', twitter: '' },
        audienceSize: '',
      });
      checkAffiliateStatus();
      setTimeout(() => setSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || tr('Failed to submit application'));
    } finally {
      setSubmitting(false);
    }
  }

  async function savePaymentDetails() {
    if (!user) return;

    try {
      const { error: updateError } = await supabase
        .from('user_profiles')
        .update({
          bank_name: paymentDetails.bankName,
          bank_account_number: paymentDetails.accountNumber,
          bank_account_name: paymentDetails.accountName,
          paypal_email: paymentDetails.paypalEmail,
        })
        .eq('id', user.id);

      if (updateError) throw updateError;

      setSuccess(tr('Payment details saved successfully'));
      setShowPaymentDetailsModal(false);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || tr('Failed to save payment details'));
      setTimeout(() => setError(''), 3000);
    }
  }

  async function handleWithdrawalRequest() {
    if (!user) return;

    setError('');
    setWithdrawing(true);

    try {
      const amount = parseFloat(withdrawalForm.amount);

      if (isNaN(amount) || amount <= 0) {
        throw new Error(tr('Please enter a valid amount'));
      }

      if (amount < stats.minimumPayout) {
        throw new Error(`Minimum withdrawal amount is RM${stats.minimumPayout}`);
      }

      if (amount > stats.pendingEarnings) {
        throw new Error(tr('Insufficient balance'));
      }

      const paymentDetailsData: any = {};

      if (withdrawalForm.paymentMethod === 'bank_transfer') {
        if (!paymentDetails.bankName || !paymentDetails.accountNumber || !paymentDetails.accountName) {
          throw new Error(tr('Please complete your bank details first'));
        }
        paymentDetailsData.bank_name = paymentDetails.bankName;
        paymentDetailsData.account_number = paymentDetails.accountNumber;
        paymentDetailsData.account_name = paymentDetails.accountName;
      } else if (withdrawalForm.paymentMethod === 'paypal') {
        if (!paymentDetails.paypalEmail) {
          throw new Error(tr('Please provide your PayPal email'));
        }
        paymentDetailsData.paypal_email = paymentDetails.paypalEmail;
      }

      const { data, error: rpcError } = await supabase.rpc('create_withdrawal_request', {
        p_amount: amount,
        p_payment_method: withdrawalForm.paymentMethod,
        p_payment_details: paymentDetailsData,
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || tr('Failed to create withdrawal request'));
      }

      setSuccess(tr('Withdrawal request submitted successfully! We will process it within 3-5 business days.'));
      setShowWithdrawModal(false);
      setWithdrawalForm({ amount: '', paymentMethod: 'bank_transfer' });
      loadAffiliateData();
      setTimeout(() => setSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || tr('Failed to submit withdrawal request'));
    } finally {
      setWithdrawing(false);
    }
  }

  async function copyReferralLink() {
    if (!referralLink) return;

    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  }

  function shareOnSocial(platform: string) {
    const text = encodeURIComponent(tr('Join PromptGalerix and unlock amazing AI prompts! Use my referral link:'));
    const url = encodeURIComponent(referralLink);

    const shareUrls: Record<string, string> = {
      twitter: `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      whatsapp: `https://wa.me/?text=${text}%20${url}`,
    };

    if (shareUrls[platform]) {
      window.open(shareUrls[platform], '_blank', 'width=600,height=400');
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'pending':
        return <Clock size={13} />;
      case 'approved':
      case 'paid':
        return <CheckCircle size={13} />;
      case 'rejected':
        return <XCircle size={13} />;
      default:
        return <Clock size={13} />;
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'pending':
        return 'bg-amber-50 text-amber-700';
      case 'approved':
        return 'bg-gray-100 text-gray-700';
      case 'paid':
        return 'bg-emerald-50 text-emerald-700';
      case 'rejected':
        return 'bg-red-50 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  }

  const hasPendingWithdrawal = withdrawals.some(w => w.status === 'pending');
  const canWithdraw = stats.pendingEarnings >= stats.minimumPayout && !hasPendingWithdrawal;

  if (!user) {
    navigate('/login');
    return null;
  }

  const STATUS_LABEL: Record<string, string> = { pending: tr('Menunggu'), approved: tr('Diluluskan'), paid: tr('Dibayar'), rejected: tr('Ditolak') };
  const fmtDate = (d: string) => new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const shareButtons = [
    { key: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
    { key: 'facebook', label: 'Facebook', icon: Facebook },
    { key: 'twitter', label: 'X', icon: Send },
    { key: 'linkedin', label: 'LinkedIn', icon: Linkedin },
  ];

  return (
    <PremiumFeatureGuard feature="affiliate_program">
      <div className="min-h-screen bg-gray-50 pb-24 lg:pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 h-9 pl-2 pr-3 -ml-2 mb-2 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
          >
            <ArrowLeft size={17} /> {tr('Kembali')}
          </button>

          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
            <div>
              <h1 className="text-2xl sm:text-[28px] font-semibold text-gray-900 tracking-tight">{tr('Affiliate')}</h1>
              <p className="text-sm text-gray-500 mt-1">{trf('Dapat {pct} komisen setiap kali rujukan anda melanggan pakej berbayar.', { pct: pctLabel })}</p>
            </div>
            {hasAffiliateRole && (
              <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium self-start sm:self-auto">
                <CheckCircle size={13} /> {tr('Affiliate aktif')}
              </span>
            )}
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="mb-5 flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3 text-sm text-emerald-700">
              <CheckCircle size={16} className="mt-0.5 shrink-0" /> <span>{success}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-40 rounded-2xl bg-gray-200/70" />
              <div className="h-28 rounded-2xl bg-gray-200/70" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Join / pending */}
              {!hasAffiliateRole && (
                <div className="rounded-2xl bg-white border border-gray-100 p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-5">
                  <div className="flex-1 min-w-0">
                    {hasApplication ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-amber-50 text-amber-700 text-xs font-medium mb-2.5">
                          <Clock size={12} /> {tr('Sedang disemak')}
                        </span>
                        <h2 className="text-lg font-semibold text-gray-900 mb-1">{tr('Permohonan anda sedang disemak')}</h2>
                        <p className="text-sm text-gray-500">{tr('Kami akan maklumkan melalui emel bila permohonan diluluskan.')}</p>
                      </>
                    ) : (
                      <>
                        <h2 className="text-lg font-semibold text-gray-900 mb-1">{tr('Jadi affiliate PromptGalerix')}</h2>
                        <p className="text-sm text-gray-500 mb-4">{trf('Kongsi pautan anda. Bila rakan daftar melalui pautan itu dan melanggan, {pct} daripada bayaran mereka masuk ke baki anda.', { pct: pctLabel })}</p>
                        <ol className="grid sm:grid-cols-3 gap-3">
                          {[tr('Mohon & diluluskan'), tr('Kongsi pautan rujukan'), trf('Terima {pct} bila rakan melanggan', { pct: pctLabel })].map((t, i) => (
                            <li key={t} className="flex items-center gap-2.5 text-[13px] text-gray-700">
                              <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                              {t}
                            </li>
                          ))}
                        </ol>
                      </>
                    )}
                  </div>
                  {!hasApplication && (
                    <button
                      onClick={() => setShowApplicationModal(true)}
                      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors shrink-0"
                    >
                      <UserPlus size={16} /> {tr('Mohon jadi affiliate')}
                    </button>
                  )}
                </div>
              )}

              {/* Balance + stats */}
              <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-5">
                <div className="rounded-2xl bg-white border border-gray-100 p-5 sm:p-6 flex flex-col">
                  <p className="text-[13px] text-gray-500 mb-1">{tr('Baki boleh dikeluarkan')}</p>
                  <p className="text-4xl font-semibold text-gray-900 tracking-tight tabular-nums mb-1">RM{stats.pendingEarnings.toFixed(2)}</p>
                  <p className="text-xs text-gray-400 mb-5">
                    {hasPendingWithdrawal ? tr('Ada permohonan pengeluaran sedang diproses') : trf('Minimum pengeluaran RM{n}', { n: stats.minimumPayout })} · {trf('Jumlah komisen RM{n}', { n: stats.totalEarnings.toFixed(2) })}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <button
                      onClick={() => setShowWithdrawModal(true)}
                      disabled={!canWithdraw}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Wallet size={15} /> {tr('Keluarkan wang')}
                    </button>
                    <button
                      onClick={() => setShowPaymentDetailsModal(true)}
                      className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      {tr('Butiran pembayaran')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 lg:grid-cols-1 rounded-2xl bg-white border border-gray-100 divide-x lg:divide-x-0 lg:divide-y divide-gray-100 overflow-hidden">
                  {[
                    { label: tr('Jumlah rujukan'), value: String(stats.totalReferrals), icon: Users },
                    { label: tr('Langganan aktif'), value: String(stats.activeReferrals), icon: TrendingUp },
                    { label: tr('Jumlah dibayar'), value: `RM${stats.paidEarnings.toFixed(2)}`, icon: DollarSign },
                  ].map((st) => {
                    const Icon = st.icon;
                    return (
                      <div key={st.label} className="p-4 lg:px-5 lg:py-4 lg:flex lg:items-center lg:gap-3">
                        <Icon size={16} strokeWidth={1.75} className="text-gray-400 mb-2 lg:mb-0" />
                        <p className="text-lg font-semibold text-gray-900 tabular-nums lg:order-last lg:ml-auto">{st.value}</p>
                        <p className="text-xs text-gray-500 mt-0.5 lg:mt-0">{st.label}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Referral link */}
              <div className="rounded-2xl bg-white border border-gray-100 p-5 sm:p-6">
                <h2 className="text-[15px] font-semibold text-gray-900">{tr('Pautan rujukan anda')}</h2>
                <p className="text-[13px] text-gray-500 mt-0.5 mb-4">{tr('Sesiapa yang daftar melalui pautan ini dikira sebagai rujukan anda.')}</p>
                <div className="flex gap-2 mb-4">
                  <div className="relative flex-1 min-w-0">
                    <Link2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={referralLink}
                      readOnly
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-full h-11 pl-9 pr-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none truncate"
                    />
                  </div>
                  <button
                    onClick={copyReferralLink}
                    className={`inline-flex items-center gap-2 h-11 px-4 rounded-xl text-sm font-medium transition-colors shrink-0 ${
                      copied ? 'bg-emerald-500 text-white' : 'bg-gray-900 text-white hover:bg-gray-800'
                    }`}
                  >
                    {copied ? <Check size={16} strokeWidth={2.5} /> : <Copy size={15} />}
                    {copied ? tr('Disalin') : tr('Salin')}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {shareButtons.map((b) => {
                    const Icon = b.icon;
                    return (
                      <button
                        key={b.key}
                        onClick={() => shareOnSocial(b.key)}
                        className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 h-14 sm:h-10 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors"
                      >
                        <Icon size={16} strokeWidth={1.75} />
                        <span className="text-[11px] sm:text-[13px]">{b.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* How it pays */}
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  { icon: Target, title: trf('{pct} komisen', { pct: pctLabel }), text: tr('Daripada bayaran langganan rujukan anda, masuk terus ke baki.') },
                  recurring
                    ? { icon: Award, title: tr('Setiap pembaharuan'), text: tr('Dapat lagi setiap kali rujukan memperbaharui langganan.') }
                    : { icon: Award, title: tr('Bayaran pertama'), text: tr('Dikira pada bayaran langganan pertama rujukan anda.') },
                  { icon: Sparkles, title: tr('Automatik'), text: tr('Dikreditkan sebaik bayaran pelanggan berjaya.') },
                ].map((f) => {
                  const Icon = f.icon;
                  return (
                    <div key={f.title} className="rounded-2xl bg-white border border-gray-100 p-4 flex gap-3">
                      <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                        <Icon size={16} strokeWidth={1.75} className="text-gray-700" />
                      </span>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{f.title}</p>
                        <p className="text-[13px] text-gray-500 leading-snug">{f.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Referrals */}
              <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
                <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-gray-100">
                  <h2 className="text-[15px] font-semibold text-gray-900">{tr('Rujukan anda')}</h2>
                  <span className="text-xs text-gray-400">{referrals.length}</span>
                </div>
                {referrals.length === 0 ? (
                  <div className="px-6 py-10 text-center">
                    <Gift size={22} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm text-gray-500">{tr('Belum ada rujukan. Kongsi pautan anda untuk mula.')}</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {referrals.map((r) => (
                      <li key={r.id} className="flex items-center gap-3 px-5 sm:px-6 py-3.5">
                        <span className="w-8 h-8 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold flex items-center justify-center shrink-0">
                          {r.referred_user_email.charAt(0).toUpperCase()}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-900 truncate">{r.referred_user_email}</p>
                          <p className="text-xs text-gray-400">{fmtDate(r.created_at)}</p>
                        </div>
                        <span className={`hidden sm:inline-flex h-6 px-2.5 items-center rounded-full text-xs font-medium ${
                          r.subscription_created ? 'bg-emerald-50 text-emerald-700' : r.signup_completed ? 'bg-gray-100 text-gray-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                          {r.subscription_created ? tr('Melanggan') : r.signup_completed ? tr('Sudah daftar') : 'Menunggu'}
                        </span>
                        <div className="text-right">
                          <p className="text-sm font-medium text-gray-900 tabular-nums">RM{parseFloat(r.commission_amount.toString()).toFixed(2)}</p>
                          {r.commission_paid && <p className="text-[11px] text-emerald-600">{tr('Dibayar')}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Commission history */}
              <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
                <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-gray-100">
                  <div>
                    <h2 className="text-[15px] font-semibold text-gray-900">{tr('Sejarah komisen')}</h2>
                    <p className="text-xs text-gray-500 mt-0.5">{trf('{pct} daripada setiap bayaran langganan rujukan anda.', { pct: pctLabel })}</p>
                  </div>
                  <span className="text-xs text-gray-400">{commissions.length}</span>
                </div>
                {commissions.length === 0 ? (
                  <p className="px-6 py-8 text-center text-[13px] text-gray-500">{tr('Komisen muncul di sini sebaik rujukan anda membuat bayaran langganan.')}</p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {commissions.map((c) => {
                      const who = referrals.find((r) => r.referred_user_id === c.referred_user_id)?.referred_user_email || tr('Rujukan');
                      return (
                        <li key={c.id} className="flex items-center gap-3 px-5 sm:px-6 py-3.5">
                          <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                            <TrendingUp size={14} />
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-gray-900 truncate">{who}</p>
                            <p className="text-xs text-gray-400">
                              {c.is_renewal ? tr('Pembaharuan') : tr('Langganan baru')} · RM{Number(c.gross_amount).toFixed(2)} · {fmtDate(c.created_at)}
                            </p>
                          </div>
                          <p className="text-sm font-semibold text-emerald-600 tabular-nums">+RM{Number(c.commission_amount).toFixed(2)}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Withdrawals */}
              {withdrawals.length > 0 && (
                <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
                  <div className="px-5 sm:px-6 py-4 border-b border-gray-100">
                    <h2 className="text-[15px] font-semibold text-gray-900">{tr('Sejarah pengeluaran')}</h2>
                  </div>
                  <ul className="divide-y divide-gray-100">
                    {withdrawals.map((w) => (
                      <li key={w.id} className="flex items-center gap-3 px-5 sm:px-6 py-3.5">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 tabular-nums">RM{parseFloat(w.amount.toString()).toFixed(2)}</p>
                          <p className="text-xs text-gray-400 truncate">
                            {fmtDate(w.created_at)} · {w.payment_method.replace('_', ' ')}
                            {w.transaction_id ? ` · Ruj: ${w.transaction_id}` : ''}
                          </p>
                          {w.admin_notes && <p className="text-xs text-gray-500 mt-0.5">{w.admin_notes}</p>}
                        </div>
                        <span className={`inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-xs font-medium ${getStatusColor(w.status)}`}>
                          {getStatusIcon(w.status)} {STATUS_LABEL[w.status] || w.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Cross-link */}
              <button
                onClick={() => navigate('/contributor')}
                className="w-full flex items-center gap-3 rounded-2xl bg-white border border-gray-100 p-4 sm:p-5 text-left hover:border-gray-200 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                  <Briefcase size={17} strokeWidth={1.75} className="text-gray-700" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-gray-900">{tr('Ada prompt sendiri?')}</span>
                  <span className="block text-[13px] text-gray-500">{tr('Jadi contributor dan dapat RM10 setiap 1,000 salinan prompt anda.')}</span>
                </span>
                <ArrowRight size={16} className="text-gray-400 shrink-0" />
              </button>
            </div>
          )}
        </div>
      </div>

      {showWithdrawModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-gray-900">{tr('Request Withdrawal')}</h3>
              <button
                onClick={() => setShowWithdrawModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-xl">
              <p className="text-sm text-blue-900">
                <strong>{tr('Available Balance:')}</strong> RM{stats.pendingEarnings.toFixed(2)}
              </p>
              <p className="text-xs text-blue-700 mt-1">
                {trf('Minimum pengeluaran RM{n}', { n: stats.minimumPayout })}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  {tr('Amount (RM)')}
                </label>
                <input
                  type="number"
                  value={withdrawalForm.amount}
                  onChange={(e) => setWithdrawalForm({ ...withdrawalForm, amount: e.target.value })}
                  placeholder={`Min RM${stats.minimumPayout}`}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  {tr('Payment Method')}
                </label>
                <select
                  value={withdrawalForm.paymentMethod}
                  onChange={(e) => setWithdrawalForm({ ...withdrawalForm, paymentMethod: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-transparent"
                >
                  <option value="bank_transfer">{tr('Bank Transfer')}</option>
                  <option value="paypal">PayPal</option>
                  <option value="wise">Wise</option>
                  <option value="other">{tr('Other')}</option>
                </select>
              </div>

              {withdrawalForm.paymentMethod === 'bank_transfer' && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <p className="text-xs text-amber-800">
                    {paymentDetails.bankName && paymentDetails.accountNumber
                      ? `Bank: ${paymentDetails.bankName} - ${paymentDetails.accountNumber}`
                      : tr('Please update your payment details first')}
                  </p>
                  <button
                    onClick={() => {
                      setShowWithdrawModal(false);
                      setShowPaymentDetailsModal(true);
                    }}
                    className="text-xs text-gray-900 hover:text-gray-700 font-semibold mt-1"
                  >
                    {tr('Update Payment Details')}
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowWithdrawModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={handleWithdrawalRequest}
                disabled={withdrawing}
                className="flex-1 px-4 py-2 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {withdrawing ? 'Processing...' : tr('Submit Request')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPaymentDetailsModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-gray-900">{tr('Payment Details')}</h3>
              <button
                onClick={() => setShowPaymentDetailsModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X size={24} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <h4 className="font-semibold text-gray-900 mb-3">{tr('Bank Transfer Details')}</h4>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {tr('Bank Name')}
                    </label>
                    <input
                      type="text"
                      value={paymentDetails.bankName}
                      onChange={(e) => setPaymentDetails({ ...paymentDetails, bankName: e.target.value })}
                      placeholder="e.g., Maybank, CIMB, etc."
                      className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {tr('Account Number')}
                    </label>
                    <input
                      type="text"
                      value={paymentDetails.accountNumber}
                      onChange={(e) => setPaymentDetails({ ...paymentDetails, accountNumber: e.target.value })}
                      placeholder={tr('Your bank account number')}
                      className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-transparent"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {tr('Account Name')}
                    </label>
                    <input
                      type="text"
                      value={paymentDetails.accountName}
                      onChange={(e) => setPaymentDetails({ ...paymentDetails, accountName: e.target.value })}
                      placeholder={tr('Account holder name')}
                      className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-200">
                <h4 className="font-semibold text-gray-900 mb-3">{tr('PayPal Details')}</h4>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {tr('PayPal Email')}
                  </label>
                  <input
                    type="email"
                    value={paymentDetails.paypalEmail}
                    onChange={(e) => setPaymentDetails({ ...paymentDetails, paypalEmail: e.target.value })}
                    placeholder="your@paypal.com"
                    className="w-full px-4 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-transparent"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowPaymentDetailsModal(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={savePaymentDetails}
                className="flex-1 px-4 py-2 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors"
              >
                {tr('Save Details')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showApplicationModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-gray-900">{tr('Become an Affiliate')}</h3>
              <button
                onClick={() => setShowApplicationModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <DollarSign className="text-white" size={20} strokeWidth={2.5} />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 text-sm">{trf('Dapat {pct} komisen', { pct: pctLabel })}</h4>
                  <p className="text-xs text-gray-600">{tr('Setiap kali rujukan anda melanggan pakej berbayar')}</p>
                </div>
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-6 flex items-center gap-2">
              <AlertCircle className="text-amber-600 flex-shrink-0" size={18} />
              <p className="text-xs text-gray-700">
                <span className="font-semibold">{tr('Note:')}</span> {tr('You must be a paid member to apply as an affiliate')}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Why do you want to become an affiliate? *')}
                </label>
                <textarea
                  value={applicationForm.reason}
                  onChange={(e) => setApplicationForm({ ...applicationForm, reason: e.target.value })}
                  placeholder={tr('Tell us about your audience, content strategy, and why you\'d be a great affiliate...')}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Website or Blog URL (Optional)')}
                </label>
                <input
                  type="url"
                  value={applicationForm.website}
                  onChange={(e) => setApplicationForm({ ...applicationForm, website: e.target.value })}
                  placeholder="https://yourwebsite.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  {tr('Social Media Links (Optional)')}
                </label>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={applicationForm.socialMedia.facebook}
                    onChange={(e) => setApplicationForm({
                      ...applicationForm,
                      socialMedia: { ...applicationForm.socialMedia, facebook: e.target.value }
                    })}
                    placeholder="Facebook profile/page"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                  />
                  <input
                    type="text"
                    value={applicationForm.socialMedia.instagram}
                    onChange={(e) => setApplicationForm({
                      ...applicationForm,
                      socialMedia: { ...applicationForm.socialMedia, instagram: e.target.value }
                    })}
                    placeholder={tr('Instagram profile')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                  />
                  <input
                    type="text"
                    value={applicationForm.socialMedia.youtube}
                    onChange={(e) => setApplicationForm({
                      ...applicationForm,
                      socialMedia: { ...applicationForm.socialMedia, youtube: e.target.value }
                    })}
                    placeholder={tr('YouTube channel')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                  />
                  <input
                    type="text"
                    value={applicationForm.socialMedia.twitter}
                    onChange={(e) => setApplicationForm({
                      ...applicationForm,
                      socialMedia: { ...applicationForm.socialMedia, twitter: e.target.value }
                    })}
                    placeholder="Twitter/X profile"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Estimated Audience Size (Optional)')}
                </label>
                <select
                  value={applicationForm.audienceSize}
                  onChange={(e) => setApplicationForm({ ...applicationForm, audienceSize: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                >
                  <option value="">{tr('Select range')}</option>
                  <option value="0-1000">0 - 1,000</option>
                  <option value="1000-5000">1,000 - 5,000</option>
                  <option value="5000-10000">5,000 - 10,000</option>
                  <option value="10000-50000">10,000 - 50,000</option>
                  <option value="50000+">50,000+</option>
                </select>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowApplicationModal(false)}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={submitApplication}
                disabled={!applicationForm.reason.trim() || submitting}
                className="flex-1 px-4 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
              >
                {submitting ? 'Submitting...' : tr('Submit Application')}
              </button>
            </div>
          </div>
        </div>
      )}
    </PremiumFeatureGuard>
  );
}
