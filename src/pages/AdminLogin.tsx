import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, ArrowLeft, ArrowRight, ShieldCheck, Eye, EyeOff, Lock } from 'lucide-react';
import { loginAdmin } from '../lib/adminAuth';
import { authInputClass, authLabelClass } from '../components/AuthLayout';

import { Wordmark } from '../components/Wordmark';
/* Admin sign-in: a calm, centred card that matches the user auth screens, with no heavy images. */
export function AdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await loginAdmin(username, password);
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Log masuk gagal. Sila cuba lagi.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col px-6 sm:px-10 py-6">
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300"
          aria-label="Kembali ke laman utama"
        >
          <span className="w-8 h-8 rounded-lg bg-gray-900 flex items-center justify-center">
            <Sparkles size={16} className="text-white" strokeWidth={2.5} />
          </span>
          <span className="font-semibold text-gray-900 text-[15px] tracking-tight">
            <Wordmark />
          </span>
        </button>
        <button
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors"
        >
          <ArrowLeft size={15} /> Log masuk pengguna
        </button>
      </div>

      <div className="flex-1 flex items-center justify-center py-10">
        <div className="w-full max-w-[400px]">
          <div className="rounded-3xl bg-white border border-gray-100 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-12px_rgba(0,0,0,0.08)] p-6 sm:p-8">
            <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-gray-100 text-gray-700 text-xs font-medium mb-5">
              <ShieldCheck size={14} strokeWidth={2} /> Panel admin
            </span>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight mb-1.5">Log masuk admin</h1>
            <p className="text-sm text-gray-500 mb-7">Untuk pentadbir PromptGalerix sahaja.</p>

            {error && (
              <div className="mb-5 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-[13px] text-red-700">{error}</div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="admin-username" className={authLabelClass}>Emel atau nama pengguna</label>
                <input
                  id="admin-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  className={authInputClass}
                  placeholder="admin@promptgalerix.my"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className={authLabelClass}>Kata laluan</label>
                <div className="relative">
                  <input
                    id="admin-password"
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
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                    aria-label={showPassword ? 'Sembunyi kata laluan' : 'Tunjuk kata laluan'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed group"
              >
                {loading ? (
                  <>
                    <span className="inline-block animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
                    Sedang log masuk...
                  </>
                ) : (
                  <>
                    Log masuk <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
                  </>
                )}
              </button>
            </form>

          </div>

          <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400 mt-5">
            <Lock size={12} /> Sesi admin dilindungi dan tamat secara automatik.
          </p>
        </div>
      </div>
    </div>
  );
}
