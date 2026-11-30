import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import { AuthLayout, authInputClass, authLabelClass } from '../components/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { clearPendingPlan } from '../lib/planCheckout';
import { getPendingReferral, claimPendingReferral } from '../lib/referral';
import { tr } from '../lib/i18n';

export function PaidRegistration() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshProfile } = useAuth();
  const [details, setDetails] = useState<{ email: string; tier: string } | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [activated, setActivated] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sessionId = params.get('session_id');

  async function request(body: object, signal?: AbortSignal) {
    const saved = JSON.parse(sessionStorage.getItem('pg_paid_signup') || '{}');
    if (!sessionId || saved.sessionId !== sessionId || !saved.claimToken) throw new Error('INVALID_PAYMENT');
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/stripe-register`, {
      method: 'POST', signal,
      headers: { Apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ session_id: sessionId, claim_token: saved.claimToken, ...body }),
    });
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || 'REGISTRATION_FAILED');
    return data;
  }

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    setError('');
    async function verify() {
      try {
        const data = await request({}, controller.signal);
        if (controller.signal.aborted) return;
        if (data.confirmed === true && typeof data.email === 'string' && typeof data.tier_slug === 'string') {
          setDetails({ email: data.email, tier: data.tier_slug });
          setFullName(typeof data.full_name === 'string' ? data.full_name.slice(0, 150) : '');
          setPhone(typeof data.phone_number === 'string' ? data.phone_number.slice(0, 40) : '');
        } else if (++count < 30) {
          timer = setTimeout(verify, 2000);
        } else {
          setError(tr('Bayaran belum disahkan. Semak semula tanpa membuat bayaran baharu.'));
        }
      } catch {
        if (!controller.signal.aborted) setError(tr('Tidak dapat mengesahkan bayaran. Buka halaman ini dalam pelayar yang digunakan untuk membayar dan cuba semula.'));
      }
    }
    verify();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [sessionId, attempt]);

  useEffect(() => {
    if (activated && user) {
      sessionStorage.removeItem('pg_paid_signup');
      clearPendingPlan();
      claimPendingReferral();
      navigate('/', { replace: true });
    }
  }, [activated, user, navigate]);

  useEffect(() => {
    if (!activated || user) return;
    const timer = setTimeout(() => {
      setError(tr('Akaun telah dicipta tetapi log masuk belum selesai. Semak semula di sini tanpa membuat bayaran baharu.'));
    }, 15000);
    return () => clearTimeout(timer);
  }, [activated, user]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || activated) return;
    setBusy(true); setError('');
    try {
      const data = await request({ password, full_name: fullName, phone_number: phone, referral_code: getPendingReferral() });
      if (!data.confirmed || typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string') throw new Error('REGISTRATION_FAILED');
      const { error } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (error) throw error;
      setActivated(true);
      setPassword('');
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setError(code === 'PAYMENT_LINK_REQUIRED'
        ? tr('Bayaran ini perlu dipautkan oleh pentadbir kerana akaun mempunyai rekod Stripe sedia ada. Jangan buat bayaran baharu.')
        : code === 'WEAK_PASSWORD'
        ? tr('Pilih kata laluan unik yang belum pernah terdedah; minimum 6 aksara.')
        : code === 'ACCOUNT_DETAILS_REQUIRED' || code === 'INVALID_CREDENTIALS'
          ? tr('Gunakan kata laluan asal jika emel ini sudah mempunyai akaun. Bayaran anda tidak perlu diulang.')
          : tr('Akaun belum dapat diaktifkan. Cuba semula di sini; jangan buat bayaran baharu.'));
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={tr('Lengkapkan akaun selepas bayaran')} subtitle={tr('Bayaran disahkan oleh Stripe sebelum akaun berbayar diaktifkan.')}>
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {activated ? <div role="status" className="space-y-4 text-sm text-emerald-800">
        <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-4"><Loader2 size={24} className="shrink-0 animate-spin" /><span>{tr('Akaun telah dicipta. Log masuk sedang diselesaikan...')}</span></div>
        {error && <button type="button" onClick={() => {
          refreshProfile().catch(() => setError(tr('Log masuk belum dapat diselesaikan. Cuba semak semula tanpa membuat bayaran baharu.')));
        }} className="rounded-xl bg-gray-900 px-4 py-3 text-white">{tr('Semak semula')}</button>}
      </div> : !details ? <div className="space-y-4 text-sm text-gray-600">
        <p>{tr('Menyemak pembayaran Stripe...')}</p>
        {error && <button onClick={() => setAttempt(a => a + 1)} className="rounded-xl bg-gray-900 px-4 py-3 text-white">{tr('Semak semula')}</button>}
      </div> : <>
        <div className="mb-6 flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle size={24} /><span>{tr('Bayaran berjaya')} · {details.tier}</span></div>
        <form onSubmit={submit} className="space-y-4">
          <div><label className={authLabelClass} htmlFor="paid-email">{tr('Emel')}</label><input id="paid-email" value={details.email} readOnly className={authInputClass} /></div>
          <div><label className={authLabelClass} htmlFor="paid-name">{tr('Nama penuh')}</label><input id="paid-name" required maxLength={150} autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} className={authInputClass} /></div>
          <div><label className={authLabelClass} htmlFor="paid-phone">{tr('No. telefon')}</label><input id="paid-phone" required type="tel" maxLength={40} autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} className={authInputClass} /></div>
          <div><label className={authLabelClass} htmlFor="paid-password">{tr('Kata laluan')}</label><input id="paid-password" required type="password" minLength={6} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className={authInputClass} /></div>
          <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gray-900 text-sm font-medium text-white disabled:opacity-60">{busy ? tr('Mengaktifkan akaun...') : tr('Cipta akaun & masuk')}<ArrowRight size={16} /></button>
        </form>
      </>}
    </AuthLayout>
  );
}
