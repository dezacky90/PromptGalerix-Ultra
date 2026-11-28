import { useEffect, useState } from 'react';
import { CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearPendingPlan } from '../lib/planCheckout';
import { useAuth } from '../contexts/AuthContext';
import { tr } from '../lib/i18n';

export function CheckoutSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get('session_id');
  const [status, setStatus] = useState<'checking' | 'confirmed' | 'error'>('checking');
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('');
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (status === 'confirmed' && user) navigate('/', { replace: true });
  }, [status, user, navigate]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const client = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    async function confirm() {
      setStatus('checking');
      try {
        if (!sessionId) throw new Error('MISSING_SESSION');
        const raw = sessionStorage.getItem('pg_checkout_auth');
        let authSession;
        if (raw) {
          const saved = JSON.parse(raw);
          if (Date.now() - saved.created_at > 24 * 60 * 60 * 1000) {
            sessionStorage.removeItem('pg_checkout_auth');
            throw new Error('MISSING_AUTH');
          }
          const { data, error } = await client.auth.setSession(saved);
          if (error || !data.session) throw new Error('MISSING_AUTH');
          authSession = data.session;
          sessionStorage.setItem('pg_checkout_auth', JSON.stringify({
            access_token: authSession.access_token, refresh_token: authSession.refresh_token,
            created_at: saved.created_at,
          }));
        } else {
          const { data } = await supabase.auth.getSession();
          authSession = data.session;
        }
        if (!authSession) throw new Error('MISSING_AUTH');
        let checks = 0;
        async function poll() {
          if (cancelled) return;
          try {
            const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/stripe-confirm`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${authSession!.access_token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ session_id: sessionId }),
            });
            const result = await response.json();
            if (cancelled) return;
            if (!response.ok) throw new Error('CONFIRM_FAILED');
            if (result.confirmed === true) {
              const { error } = await supabase.auth.setSession({
                access_token: authSession!.access_token, refresh_token: authSession!.refresh_token,
              });
              if (error) throw new Error('MISSING_AUTH');
              sessionStorage.removeItem('pg_checkout_auth');
              clearPendingPlan();
              if (!cancelled) setStatus('confirmed');
              return;
            }
            if (++checks >= 30) throw new Error('WAITING');
            timer = setTimeout(poll, 2000);
          } catch (error) {
            if (!cancelled) {
              setStatus('error');
              setMessage(error instanceof Error && error.message === 'MISSING_AUTH'
                ? 'Bayaran boleh disahkan selepas anda log masuk semula.'
                : 'Pengesahan belum selesai. Cuba semak semula; jangan buat bayaran sekali lagi.');
            }
          }
        }
        await poll();
      } catch {
        if (!cancelled) {
          setStatus('error');
          setMessage('Log masuk semula untuk menyemak akaun anda. Pautan ini sahaja tidak mengesahkan pembayaran.');
        }
      }
    }
    void confirm();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [sessionId, attempt]);

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        {status === 'checking' ? <Loader2 className="mx-auto mb-6 h-12 w-12 animate-spin text-blue-600" />
          : status === 'confirmed' ? <CheckCircle className="mx-auto mb-6 h-12 w-12 text-emerald-600" />
          : <AlertCircle className="mx-auto mb-6 h-12 w-12 text-amber-600" />}
        <h1 className="text-2xl font-semibold leading-tight text-slate-900">
          {status === 'checking' ? tr('Mengesahkan pembayaran...') : status === 'confirmed' ? tr('Pembayaran disahkan') : tr('Pengesahan pembayaran')}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {status === 'checking' ? tr('Kami sedang menyemak bayaran Stripe dan mengaktifkan akaun anda.')
            : status === 'confirmed' ? tr('Akaun anda telah aktif. Membawa anda masuk secara automatik...') : tr(message)}
        </p>
        {status === 'error' && <div className="mt-8 flex flex-col gap-4">
          <button onClick={() => setAttempt((value) => value + 1)} className="rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-700">{tr('Semak semula')}</button>
          <Link className="text-sm font-medium text-blue-700" to="/login?paid=1">{tr('Log masuk')}</Link>
        </div>}
      </div>
    </div>
  );
}
