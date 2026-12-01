import { useState, useEffect } from 'react';
import { Eye, EyeOff, ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { AuthLayout, authInputClass, authLabelClass } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { tr } from '../lib/i18n';
import { SelectedPlanBanner } from '../components/SelectedPlanBanner';
import { getPendingPlan, setPendingPlan, clearPendingPlan, checkoutWithCredentials, checkoutErrorMessage } from '../lib/planCheckout';
export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchParams] = useSearchParams();
  const [plan, setPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [paymentReturn, setPaymentReturn] = useState(false);

  useEffect(() => {
    const qp = searchParams.get('plan');
    if (qp && qp !== 'free') setPendingPlan(qp);
    if (searchParams.get('paid') === '1') {
      setPaymentReturn(true);
      setPlan(null);
      setNotice({ tone: 'ok', text: tr('Bayaran diterima. Akaun anda akan boleh log masuk selepas pembayaran disahkan.') });
      return;
    }
    setPlan(qp && qp !== 'free' ? qp : getPendingPlan());
    if (searchParams.get('canceled') === '1') {
      setNotice({ tone: 'warn', text: tr('Bayaran dibatalkan. Log masuk untuk cuba lagi.') });
    }
  }, [searchParams]);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (plan && !paymentReturn) {
      try {
        await checkoutWithCredentials(email, password, plan);
      } catch (error) {
        setError(checkoutErrorMessage(error));
        setLoading(false);
      }
      return;
    }

    const { error } = await signIn(email, password);

    if (error) {
      // New accounts wait for approval, but may still pay for the plan they chose.
      if (/pending approval/i.test(error.message || '')) {
        if (paymentReturn) {
          setError(tr('Pembayaran sedang disahkan. Sila cuba log masuk semula selepas pengesahan selesai.'));
          setLoading(false);
          return;
        }

        if (plan) {
          try {
            await checkoutWithCredentials(email, password, plan);
            return;
          } catch (error) {
            setError(checkoutErrorMessage(error));
            setLoading(false);
            return;
          }
        }
      }
      setError(error.message);
      setLoading(false);
    } else {
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }
      if (plan) {
        navigate(`/membership?checkout=${encodeURIComponent(plan)}`);
      } else {
        navigate('/');
      }
    }
  }

  return (
    <AuthLayout
      title={tr('Log masuk')}
      subtitle={<>{tr('Selamat kembali. Masukkan butiran akaun anda.')}</>}
      footer={<>{tr('Dengan log masuk, anda bersetuju dengan Terma Perkhidmatan dan Dasar Privasi kami.')}</>}
    >
      <button
        type="button"
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-1.5 h-9 px-3 -ml-3 mb-5 rounded-full text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors"
        aria-label={tr('Kembali ke laman utama')}
      >
        <ArrowLeft size={15} /> {tr('Kembali')}
      </button>

      {notice && (
        <div className={`mb-5 rounded-xl px-3.5 py-2.5 text-[13px] border ${notice.tone === 'ok' ? 'bg-emerald-50 border-emerald-100 text-emerald-800' : 'bg-amber-50 border-amber-100 text-amber-800'}`}>{notice.text}</div>
      )}
      {plan && <SelectedPlanBanner slug={plan} onClear={() => { clearPendingPlan(); setPlan(null); }} />}
      {error && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[13px] text-red-700">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className={authLabelClass}>{tr('Emel')}</label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className={authInputClass}
            placeholder={tr('nama@email.com')}
          />
        </div>

        <div>
          <label htmlFor="login-password" className={authLabelClass}>{tr('Kata laluan')}</label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className={`${authInputClass} pr-11`}
              placeholder="••••••••"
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

        <label className="flex items-center gap-2.5 cursor-pointer select-none w-fit">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="w-4 h-4 rounded border-gray-300 accent-gray-900 cursor-pointer"
          />
          <span className="text-sm text-gray-600">{tr('Ingat saya')}</span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed group"
        >
          {loading ? (
            <>
              <span className="inline-block animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
              {tr('Sedang log masuk...')}
            </>
          ) : (
            <>
              {tr('Log masuk')} <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </>
          )}
        </button>
      </form>

      <p className="text-sm text-gray-500 text-center mt-6">
        {tr('Belum ada akaun?')}{' '}
        <button onClick={() => navigate(plan ? `/register?plan=${encodeURIComponent(plan)}` : '/register')} className="font-medium text-gray-900 hover:underline underline-offset-4">
          {tr('Daftar percuma')}
        </button>
      </p>

      <div className="flex items-center gap-3 my-6">
        <span className="h-px flex-1 bg-gray-100" />
        <span className="text-[11px] uppercase tracking-wider text-gray-400">{tr('atau')}</span>
        <span className="h-px flex-1 bg-gray-100" />
      </div>

      <button
        type="button"
        onClick={() => navigate('/admin/login')}
        className="w-full h-11 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors flex items-center justify-center gap-2"
      >
        <ShieldCheck size={16} strokeWidth={1.75} /> {tr('Log masuk sebagai admin')}
      </button>
    </AuthLayout>
  );
}
