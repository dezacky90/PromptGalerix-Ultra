import { useState, useEffect } from 'react';
import { Eye, EyeOff, ArrowRight, Phone, Check } from 'lucide-react';
import { AuthLayout, authInputClass, authLabelClass } from '../components/AuthLayout';
import { captureReferralFromUrl, getPendingReferral, claimPendingReferral } from '../lib/referral';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { tr } from '../lib/i18n';
import { SelectedPlanBanner } from '../components/SelectedPlanBanner';
import { getPendingPlan, setPendingPlan, clearPendingPlan, checkoutWithCredentials } from '../lib/planCheckout';
import { supabase } from '../lib/supabase';
export function Register() {
  const [searchParams] = useSearchParams();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    captureReferralFromUrl();
    const ref = searchParams.get('ref') || getPendingReferral();
    if (ref) {
      setReferralCode(ref);
    }
    const qp = searchParams.get('plan');
    if (qp && qp !== 'free') setPendingPlan(qp);
    setPlan(qp && qp !== 'free' ? qp : getPendingPlan());
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!fullName.trim()) {
      setError(tr('Full name is required'));
      return;
    }

    if (!phone.trim()) {
      setError(tr('Phone number is required'));
      return;
    }

    if (!email.trim()) {
      setError(tr('Email is required'));
      return;
    }

    if (password.length < 6) {
      setError(tr('Password must be at least 6 characters'));
      return;
    }

    setLoading(true);

    try {
      const { error } = await signUp(email.trim(), password, fullName.trim(), phone.trim());

      if (error) {
        console.error('Registration error:', {
          message: error.message,
          status: error.status,
          name: error.name,
          code: error.code
        });

        setError(error.message || tr('Failed to create account. Please try again.'));
        setLoading(false);
      } else {
        // Link this account to the affiliate (works now if signed in, otherwise on first login)
        if (referralCode) claimPendingReferral();

        if (plan) {
          const { error: paymentStatusError } = await supabase.rpc('mark_user_payment_pending', {
            p_tier_slug: plan,
          });

          if (paymentStatusError) {
            setLoading(false);
            setError(tr('Gagal menyediakan akaun untuk pembayaran. Sila cuba lagi.'));
            return;
          }

          // Paid plan chosen: go straight to Stripe checkout
          setPaying(true);
          try {
            await checkoutWithCredentials(email.trim(), password, plan);
            return;
          } catch (err: any) {
            setPaying(false);
            setLoading(false);
            if (err?.message === 'EMAIL_NOT_CONFIRMED') {
              setError(tr('Akaun dicipta. Sahkan emel anda dahulu, kemudian log masuk untuk teruskan bayaran.'));
            } else {
              setError(tr('Akaun dicipta, tetapi pembayaran gagal dimulakan. Log masuk untuk cuba lagi.'));
            }
            return;
          }
        }
        setSuccess(true);
        setTimeout(() => {
          navigate('/login');
        }, 2500);
      }
    } catch (err: any) {
      console.error('Unexpected registration error:', err);
      setError(err?.message || tr('An unexpected error occurred. Please try again later.'));
      setLoading(false);
    }
  }

  if (paying) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-6">
        <div className="max-w-sm w-full text-center">
          <span className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-gray-200 border-t-gray-900 mb-5" />
          <h2 className="text-xl font-semibold text-gray-900 mb-1.5">{tr('Akaun berjaya dicipta')}</h2>
          <p className="text-sm text-gray-500">{tr('Membawa anda ke halaman pembayaran selamat Stripe...')}</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-6">
        <div className="max-w-sm w-full text-center">
          <span className="w-14 h-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-5">
            <Check size={26} className="text-emerald-600" strokeWidth={2.5} />
          </span>
          <h2 className="text-2xl font-semibold text-gray-900 mb-2">{tr('Akaun berjaya dicipta')}</h2>
          <p className="text-sm text-gray-500 mb-6">
            {tr('Selamat datang ke PromptGalerix. Akaun anda sedang menunggu kelulusan, dan anda akan terima emel bila diluluskan.')}
          </p>
          <p className="inline-flex items-center gap-2 text-sm text-gray-500">
            <span className="inline-block animate-spin rounded-full h-4 w-4 border-2 border-gray-200 border-t-gray-700" />
            {tr('Membawa anda ke page log masuk...')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthLayout
      startAt={2}
      title={tr('Daftar akaun')}
      subtitle={<>{plan ? tr('Cipta akaun, kemudian terus ke pembayaran.') : tr('Percuma. Akses ribuan prompt AI dan kelas video.')}</>}
      footer={<>{tr('Dengan mendaftar, anda bersetuju dengan Terma Perkhidmatan dan Dasar Privasi kami.')}</>}
    >
      {plan && <SelectedPlanBanner slug={plan} onClear={() => { clearPendingPlan(); setPlan(null); }} />}
      {referralCode && (
        <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-100 px-3.5 py-2.5 text-[13px] text-emerald-800">
          {tr('Anda mendaftar melalui pautan rujukan rakan anda.')}
        </div>
      )}
      {error && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[13px] text-red-700">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className={authLabelClass}>{tr('Nama penuh')}</label>
          <input id="reg-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" className={authInputClass} placeholder={tr('Nama anda')} />
        </div>

        <div>
          <label htmlFor="reg-phone" className={authLabelClass}>{tr('No. telefon')}</label>
          <div className="relative">
            <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input id="reg-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required autoComplete="tel" className={`${authInputClass} pl-9`} placeholder="0123456789" />
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className={authLabelClass}>{tr('Emel')}</label>
          <input id="reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" className={authInputClass} placeholder={tr('nama@email.com')} />
        </div>

        <div>
          <label htmlFor="reg-password" className={authLabelClass}>{tr('Kata laluan')}</label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              className={`${authInputClass} pr-11`}
              placeholder={tr('Sekurang-kurangnya 6 aksara')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700"
              aria-label={showPassword ? tr('Sorok kata laluan') : tr('Tunjuk kata laluan')}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed group !mt-6"
        >
          {loading ? (
            <>
              <span className="inline-block animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
              {tr('Sedang mendaftar...')}
            </>
          ) : (
            <>
              {plan ? tr('Daftar & teruskan bayaran') : tr('Daftar sekarang')} <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </>
          )}
        </button>
      </form>

      <p className="text-sm text-gray-500 text-center mt-6">
        {tr('Sudah ada akaun?')}{' '}
        <button onClick={() => navigate(plan ? `/login?plan=${encodeURIComponent(plan)}` : '/login')} className="font-medium text-gray-900 hover:underline underline-offset-4">
          {tr('Log masuk')}
        </button>
      </p>
    </AuthLayout>
  );
}
