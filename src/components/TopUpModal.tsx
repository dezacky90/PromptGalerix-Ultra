import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Zap, Star, Check, CreditCard, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface TokenPackage {
  id: string;
  name: string;
  tokens: number;
  bonus_tokens: number;
  price_myr: number;
  is_popular: boolean;
  color_from: string;
  color_to: string;
  display_order: number;
  stripe_price_id: string | null;
}

const COLOR_MAP: Record<string, string> = {
  'from-gray-600':   '#4b5563',
  'to-gray-800':     '#1f2937',
  'from-blue-500':   '#3b82f6',
  'to-cyan-500':     '#06b6d4',
  'from-amber-500':  '#f59e0b',
  'to-orange-600':   '#ea580c',
  'from-rose-500':   '#f43f5e',
  'to-orange-500':   '#f97316',
  'from-emerald-500':'#10b981',
  'to-teal-500':     '#14b8a6',
};

function getGradient(from: string, to: string) {
  return `linear-gradient(135deg, ${COLOR_MAP[from] || '#3b82f6'}, ${COLOR_MAP[to] || '#06b6d4'})`;
}

interface TopUpModalProps {
  onClose: () => void;
}

export function TopUpModal({ onClose }: TopUpModalProps) {
  const { user, session } = useAuth();
  const [packages, setPackages] = useState<TokenPackage[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successTokens, setSuccessTokens] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase
      .from('token_packages')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .then(({ data }) => {
        if (data) {
          setPackages(data);
          const popular = data.find((p: TokenPackage) => p.is_popular);
          if (popular) setSelected(popular.id);
          else if (data.length > 0) setSelected(data[0].id);
        }
        setLoading(false);
      });
  }, []);

  async function handleTopUp() {
    if (!user || !selected || !session) return;
    const pkg = packages.find((p) => p.id === selected);
    if (!pkg || !pkg.stripe_price_id) {
      setError('Pakej ini belum tersedia. Sila cuba pakej lain.');
      return;
    }

    setProcessing(true);
    setError('');

    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/stripe-checkout`;
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          price_id: pkg.stripe_price_id,
          mode: 'payment',
          token_package_id: pkg.id,
          success_url: `${window.location.origin}/pro-tools?token_success=true`,
          cancel_url: `${window.location.origin}/pro-tools?token_cancel=true`,
        }),
      });

      const data = await res.json();

      if (data.url) {
        window.location.href = data.url;
      } else {
        setError(data.error || 'Gagal membuat sesi pembayaran.');
      }
    } catch {
      setError('Ralat rangkaian. Cuba semula.');
    } finally {
      setProcessing(false);
    }
  }

  const selectedPkg = packages.find((p) => p.id === selected);

  const modal = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl">
        <div className="relative bg-gradient-to-br from-gray-900 to-gray-800 px-6 pt-8 pb-10">
          <div className="absolute inset-0">
            <div className="absolute top-0 right-0 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-40 h-40 bg-cyan-500/10 rounded-full blur-3xl" />
          </div>

          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 bg-white/10 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 transition"
          >
            <X size={16} />
          </button>

          <div className="relative text-center">
            <div className="w-14 h-14 mx-auto mb-4 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-2xl flex items-center justify-center shadow-xl shadow-blue-500/30 rotate-3">
              <Zap size={26} className="text-white" strokeWidth={2.5} />
            </div>
            <h2 className="text-xl font-bold text-white mb-1">Top Up Tokens</h2>
            <p className="text-sm text-white/60">Choose a package to power your AI features</p>
          </div>
        </div>

        <div className="-mt-5 px-5 pb-6">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 pt-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-28 rounded-2xl bg-gray-100 animate-pulse" />
              ))}
            </div>
          ) : success ? (
            <div className="text-center py-10">
              <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-green-100 flex items-center justify-center">
                <Check size={36} className="text-green-600" strokeWidth={2.5} />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-1">Top Up Successful!</h3>
              <p className="text-gray-500 text-sm">
                <span className="font-bold text-blue-600">{successTokens} tokens</span> added to your balance
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 pt-5 mb-5">
                {packages.map((pkg) => {
                  const isSelected = selected === pkg.id;
                  const total = pkg.tokens + pkg.bonus_tokens;
                  const gradient = getGradient(pkg.color_from, pkg.color_to);

                  return (
                    <button
                      key={pkg.id}
                      onClick={() => setSelected(pkg.id)}
                      className={`relative rounded-2xl p-4 text-left transition duration-200 ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-blue-500 shadow-lg scale-[1.02]'
                          : 'hover:scale-[1.01] hover:shadow-md'
                      }`}
                      style={{ background: isSelected ? gradient : undefined, backgroundColor: isSelected ? undefined : '#f9fafb' }}
                    >
                      {pkg.is_popular && (
                        <div className="absolute -top-2 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-gradient-to-r from-amber-400 to-orange-500 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-lg whitespace-nowrap">
                          <Star size={8} fill="currentColor" />
                          POPULAR
                        </div>
                      )}

                      <div className="mb-2">
                        <span className={`text-2xl font-extrabold ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                          {total}
                        </span>
                        <span className={`text-xs ml-1 font-semibold ${isSelected ? 'text-white/70' : 'text-gray-500'}`}>
                          tokens
                        </span>
                      </div>

                      {pkg.bonus_tokens > 0 && (
                        <div className={`text-[10px] font-bold mb-2 ${isSelected ? 'text-white/80' : 'text-green-600'}`}>
                          +{pkg.bonus_tokens} bonus
                        </div>
                      )}

                      <div className={`text-base font-bold ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                        RM {Number(pkg.price_myr).toFixed(2)}
                      </div>
                      <div className={`text-[10px] mt-0.5 ${isSelected ? 'text-white/60' : 'text-gray-400'}`}>
                        {pkg.name}
                      </div>

                      {isSelected && (
                        <div className="absolute top-3 right-3 w-5 h-5 bg-white/30 rounded-full flex items-center justify-center">
                          <Check size={11} className="text-white" strokeWidth={3} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedPkg && (
                <button
                  onClick={handleTopUp}
                  disabled={processing || !selectedPkg.stripe_price_id}
                  className="w-full flex items-center justify-center gap-2 px-5 py-4 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 disabled:from-gray-300 disabled:to-gray-400 text-white font-bold rounded-2xl shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40 transition hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:shadow-none"
                >
                  {processing ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Memproses...</span>
                    </>
                  ) : !selectedPkg.stripe_price_id ? (
                    <span className="text-sm">Pakej belum tersedia</span>
                  ) : (
                    <>
                      <CreditCard size={16} />
                      <span>Beli RM {Number(selectedPkg.price_myr).toFixed(2)}</span>
                    </>
                  )}
                </button>
              )}

              {error && (
                <p className="text-center text-xs text-red-500 mt-2 font-medium">{error}</p>
              )}

              <p className="text-center text-[11px] text-gray-400 mt-3">
                Tokens are non-refundable. Used for AI generator features only.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
