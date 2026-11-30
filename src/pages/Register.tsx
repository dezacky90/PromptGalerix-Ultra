import { useState, useEffect } from 'react';
import { Eye, EyeOff, ArrowRight, Phone, CreditCard } from 'lucide-react';
import { AuthLayout, authInputClass, authLabelClass } from '../components/AuthLayout';
import { captureReferralFromUrl, getPendingReferral, claimPendingReferral } from '../lib/referral';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { tr } from '../lib/i18n';
import { SelectedPlanBanner } from '../components/SelectedPlanBanner';
import { getPendingPlan, setPendingPlan, clearPendingPlan, startPaidRegistration, checkoutErrorMessage } from '../lib/planCheckout';
export function Register() {
  const [searchParams] = useSearchParams();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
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
    if (qp === 'free') clearPendingPlan();
    setPlan(qp === 'free' ? null : qp || getPendingPlan());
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
      const { error } = await signUp(email.trim(), password, fullName.trim(), phone.trim(), 'free');

      if (error) {
        console.error('Registration error:', {
          message: error.message,
          status: error.status,
          name: error.name,
          code: error.code
        });

        setError(error.code === 'weak_password'
          ? tr('Kata laluan ini pernah terdedah dalam kebocoran data. Pilih kata laluan lain yang unik; minimum 6 aksara.')
          : tr('Failed to create account. Please try again.'));
        setLoading(false);
      } else {
        // Link this account to the affiliate (works now if signed in, otherwise on first login)
        if (referralCode) claimPendingReferral();

        navigate('/');
      }
    } catch (err: any) {
      console.error('Unexpected registration error:', err);
      setError(tr('An unexpected error occurred. Please try again later.'));
      setLoading(false);
    }
  }

  if (plan) {
    return (
      <AuthLayout startAt={2} title={tr('Bayar dahulu, kemudian cipta akaun')} subtitle={tr('Akaun Basic dan Premium hanya dicipta selepas bayaran Stripe berjaya.')}>
        <SelectedPlanBanner slug={plan} onClear={() => { clearPendingPlan(); setPlan(null); }} />
        <div className="my-6 rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm leading-relaxed text-gray-700">
          <CreditCard className="mb-3 h-6 w-6" />
          {tr('1. Selesaikan bayaran kad di Stripe. 2. Tetapkan kata laluan dan cipta akaun. 3. Terus masuk dengan pakej anda.')}
        </div>
        {searchParams.get('canceled') === '1' && <p className="mb-4 text-sm text-amber-700">{tr('Bayaran dibatalkan. Akaun belum dicipta.')}</p>}
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
        <button disabled={paying} onClick={async () => {
          setError(''); setPaying(true);
          try { await startPaidRegistration(plan); }
          catch (error) { setError(checkoutErrorMessage(error)); setPaying(false); }
        }} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gray-900 text-sm font-medium text-white disabled:opacity-60">
          {paying ? tr('Membuka Stripe...') : tr('Teruskan ke pembayaran Stripe')} <ArrowRight size={16} />
        </button>
        <p className="mt-6 text-center text-sm text-gray-500">{tr('Sudah ada akaun?')} <button onClick={() => navigate(`/login?plan=${encodeURIComponent(plan)}`)} className="font-medium text-gray-900">{tr('Log masuk')}</button></p>
        <button onClick={() => { clearPendingPlan(); navigate('/register?plan=free'); }} className="mt-4 w-full text-center text-sm text-gray-700 underline">{tr('Daftar pakej Free tanpa bayaran')}</button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      startAt={2}
      title={tr('Daftar akaun')}
      subtitle={tr('Daftar percuma dan terus masuk dengan akses pakej Free.')}
      footer={<>{tr('Dengan mendaftar, anda bersetuju dengan Terma Perkhidmatan dan Dasar Privasi kami.')}</>}
    >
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
          <p className="mt-2 text-xs leading-relaxed text-gray-500">
            {tr('Minimum 6 aksara. Gunakan kata laluan unik yang belum pernah terdedah dalam kebocoran data.')}
          </p>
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
              {tr('Daftar sekarang')} <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </>
          )}
        </button>
      </form>

      <p className="text-sm text-gray-500 text-center mt-6">
        {tr('Sudah ada akaun?')}{' '}
        <button onClick={() => navigate('/login')} className="font-medium text-gray-900 hover:underline underline-offset-4">
          {tr('Log masuk')}
        </button>
      </p>
    </AuthLayout>
  );
}
