import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, UserPlus, TrendingUp, Wallet, Search, ChevronRight, AlertCircle, Percent, Copy, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getStoredSessionToken } from '../lib/adminAuth';
import { AdminLayout } from '../components/AdminLayout';

type Affiliate = {
  user_id: string;
  name: string;
  email: string | null;
  referral_code: string | null;
  is_active: boolean | null;
  created_at: string;
  referrals: number;
  subscribed: number;
  total_earnings: number;
  pending_earnings: number;
  paid_earnings: number;
  earned_30d: number;
};
type Commission = { id: string; created_at: string; gross_amount: number; commission_percent: number; commission_amount: number; is_renewal: boolean; affiliate_name: string; customer_name: string };
type Referral = { id: string; created_at: string; subscription_created: boolean; commission_amount: number; affiliate_name: string; customer_name: string; customer_email: string | null };
type Overview = {
  percent: number;
  affiliates: Affiliate[];
  commissions: Commission[];
  referrals: Referral[];
  totals: { balance_owed: number; paid_out: number; commissions_30d: number; referrals_30d: number; withdrawals_pending: number; withdrawals_pending_count: number };
};

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const rm = (v: unknown) => `RM${n(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d: string) => new Date(d).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });

export default function AdminAffiliateMonitor() {
  const navigate = useNavigate();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'affiliates' | 'commissions' | 'referrals'>('affiliates');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError('');
    const token = getStoredSessionToken();
    const { data: res, error: err } = token
      ? await supabase.rpc('admin_get_affiliate_overview', { p_session_token: token })
      : { data: null, error: { message: 'Sesi admin tiada' } as any };
    const parsed = typeof res === 'string' ? JSON.parse(res) : res;
    if (err || !parsed || parsed.success === false) {
      setError(
        err?.message?.includes('function')
          ? 'Fungsi pemantauan belum dipasang. Jalankan migration 20261127130000_admin_program_overviews.sql di Supabase.'
          : parsed?.error || err?.message || 'Gagal memuatkan data affiliate.'
      );
      setData(null);
    } else {
      setData(parsed as Overview);
    }
    setLoading(false);
  }

  const q = query.trim().toLowerCase();
  const affiliates = useMemo(
    () => (data?.affiliates || []).filter((a) => !q || a.name?.toLowerCase().includes(q) || a.email?.toLowerCase().includes(q) || a.referral_code?.toLowerCase().includes(q)),
    [data, q]
  );
  const commissions = useMemo(
    () => (data?.commissions || []).filter((c) => !q || c.affiliate_name.toLowerCase().includes(q) || c.customer_name.toLowerCase().includes(q)),
    [data, q]
  );
  const referrals = useMemo(
    () => (data?.referrals || []).filter((r) => !q || r.affiliate_name.toLowerCase().includes(q) || r.customer_name.toLowerCase().includes(q) || r.customer_email?.toLowerCase().includes(q)),
    [data, q]
  );

  const totalRefs = (data?.affiliates || []).reduce((s, a) => s + n(a.referrals), 0);
  const totalSubs = (data?.affiliates || []).reduce((s, a) => s + n(a.subscribed), 0);
  const conversion = totalRefs ? Math.round((totalSubs / totalRefs) * 100) : 0;
  const pct = n(data?.percent || 20);

  function copyCode(code: string) {
    navigator.clipboard?.writeText(code);
    setCopied(code);
    window.setTimeout(() => setCopied(''), 1500);
  }

  const kpis = data
    ? [
        { label: 'Affiliate', value: (data.affiliates || []).length.toLocaleString('en-US'), hint: `${(data.affiliates || []).filter((a) => n(a.referrals) > 0).length} ada rujukan`, icon: Users },
        { label: 'Rujukan', value: totalRefs.toLocaleString('en-US'), hint: `+${n(data?.totals?.referrals_30d)} dalam 30 hari`, icon: UserPlus },
        { label: 'Kadar melanggan', value: `${conversion}%`, hint: `${totalSubs} daripada ${totalRefs} rujukan`, icon: Percent },
        { label: 'Komisen 30 hari', value: rm(data?.totals?.commissions_30d), hint: `${pct}% setiap bayaran`, icon: TrendingUp },
      ]
    : [];

  return (
    <AdminLayout title="Affiliate" breadcrumb="Pengguna" onRefresh={load} refreshing={loading}>
      <div className="max-w-6xl mx-auto">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Affiliate</h1>
          <p className="text-sm text-gray-500 mt-0.5">Pantau rujukan, kadar melanggan dan komisen {pct}% setiap affiliate.</p>
        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 mb-5">
            <AlertCircle size={17} className="shrink-0 mt-0.5" /> {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-2xl img-skeleton" />)}</div>
            <div className="h-72 rounded-2xl img-skeleton" />
          </div>
        ) : data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
              {kpis.map((k) => {
                const Icon = k.icon;
                return (
                  <div key={k.label} className="rounded-2xl bg-white border border-gray-100 p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[13px] text-gray-500">{k.label}</span>
                      <Icon size={15} strokeWidth={1.75} className="text-gray-300" />
                    </div>
                    <p className="text-2xl font-semibold text-gray-900 tabular-nums tracking-tight">{k.value}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{k.hint}</p>
                  </div>
                );
              })}
            </div>

            {/* Money owed */}
            <button
              onClick={() => navigate('/admin/withdrawals')}
              className="w-full flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-white border border-gray-100 px-4 sm:px-5 py-3.5 mb-5 text-left hover:border-gray-200 transition-colors"
            >
              <span className="flex items-center gap-3 flex-1">
                <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center"><Wallet size={16} className="text-gray-700" /></span>
                <span>
                  <span className="block text-sm font-medium text-gray-900">Baki affiliate belum dibayar: {rm(data?.totals?.balance_owed)}</span>
                  <span className="block text-xs text-gray-500">Sudah dibayar {rm(data?.totals?.paid_out)} · {n(data?.totals?.withdrawals_pending_count)} permohonan pengeluaran menunggu ({rm(data?.totals?.withdrawals_pending)})</span>
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-700">Proses pengeluaran <ChevronRight size={14} /></span>
            </button>

            <section className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-gray-100">
                <div className="inline-flex p-1 rounded-xl bg-gray-100 self-start">
                  {([
                    ['affiliates', `Affiliate (${(data.affiliates || []).length})`],
                    ['commissions', `Komisen (${(data.commissions || []).length})`],
                    ['referrals', `Rujukan (${(data.referrals || []).length})`],
                  ] as const).map(([k, l]) => (
                    <button key={k} onClick={() => setTab(k)} className={`h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors ${tab === k ? 'bg-white text-gray-900 font-medium shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
                      {l}
                    </button>
                  ))}
                </div>
                <div className="relative lg:ml-auto lg:w-64">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari nama, emel atau kod" className="w-full h-9 pl-9 pr-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100" />
                </div>
              </div>

              {tab === 'affiliates' && (
                affiliates.length === 0 ? <p className="px-5 py-12 text-center text-sm text-gray-500">Tiada affiliate</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                          <th className="pl-5 pr-2 py-3 font-medium">Affiliate</th>
                          <th className="px-3 py-3 font-medium text-right">Rujukan</th>
                          <th className="px-3 py-3 font-medium text-right hidden sm:table-cell">Melanggan</th>
                          <th className="px-3 py-3 font-medium text-right hidden md:table-cell">30 hari</th>
                          <th className="px-3 py-3 font-medium text-right hidden md:table-cell">Jumlah komisen</th>
                          <th className="pl-3 pr-5 py-3 font-medium text-right">Baki</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {affiliates.map((a, i) => {
                          const conv = n(a.referrals) ? Math.round((n(a.subscribed) / n(a.referrals)) * 100) : 0;
                          return (
                            <tr key={a.user_id} className="hover:bg-gray-50">
                              <td className="pl-5 pr-2 py-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="hidden sm:inline w-5 text-xs font-semibold text-gray-400 tabular-nums">{i + 1}</span>
                                  <span className="w-9 h-9 rounded-full bg-gray-100 text-gray-600 text-sm font-semibold flex items-center justify-center shrink-0">{(a.name || '?').charAt(0).toUpperCase()}</span>
                                  <span className="min-w-0">
                                    <span className="block font-medium text-gray-900 truncate max-w-[130px] sm:max-w-[180px]">{a.name}</span>
                                    <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                      <span className="truncate max-w-[130px] sm:max-w-[150px]">{a.email}</span>
                                      {a.referral_code && (
                                        <button onClick={() => copyCode(a.referral_code!)} className="hidden sm:inline-flex items-center gap-1 h-5 px-1.5 rounded bg-gray-100 text-[10px] font-mono text-gray-600 hover:text-gray-900" title="Salin kod rujukan">
                                          {a.referral_code} {copied === a.referral_code ? <Check size={10} /> : <Copy size={10} />}
                                        </button>
                                      )}
                                    </span>
                                  </span>
                                </div>
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums text-gray-900">{n(a.referrals)}</td>
                              <td className="px-3 py-3 text-right hidden sm:table-cell">
                                <span className="tabular-nums text-gray-900">{n(a.subscribed)}</span>
                                <span className="block text-[11px] text-gray-400">{conv}%</span>
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums text-gray-700 hidden md:table-cell">{rm(a.earned_30d)}</td>
                              <td className="px-3 py-3 text-right tabular-nums text-gray-700 hidden md:table-cell">{rm(a.total_earnings)}</td>
                              <td className="pl-3 pr-5 py-3 text-right">
                                <span className={`tabular-nums font-semibold ${n(a.pending_earnings) >= 50 ? 'text-emerald-600' : 'text-gray-900'}`}>{rm(a.pending_earnings)}</span>
                                {n(a.pending_earnings) >= 50 && <span className="block text-[11px] text-emerald-600">boleh dikeluarkan</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {tab === 'commissions' && (
                commissions.length === 0 ? <p className="px-5 py-12 text-center text-sm text-gray-500">Belum ada komisen. Komisen dikreditkan automatik bila rujukan membayar langganan.</p> : (
                  <ul className="divide-y divide-gray-100">
                    {commissions.map((c) => (
                      <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                        <span className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0"><TrendingUp size={14} /></span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-900 truncate"><span className="font-medium">{c.affiliate_name}</span> <span className="text-gray-400">dari</span> {c.customer_name}</p>
                          <p className="text-xs text-gray-400">{c.is_renewal ? 'Pembaharuan' : 'Langganan baru'} · bayaran {rm(c.gross_amount)} · {n(c.commission_percent)}% · {fmtDate(c.created_at)}</p>
                        </div>
                        <span className="text-sm font-semibold text-emerald-600 tabular-nums">+{rm(c.commission_amount)}</span>
                      </li>
                    ))}
                  </ul>
                )
              )}

              {tab === 'referrals' && (
                referrals.length === 0 ? <p className="px-5 py-12 text-center text-sm text-gray-500">Tiada rujukan</p> : (
                  <ul className="divide-y divide-gray-100">
                    {referrals.map((r) => (
                      <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-900 truncate">{r.customer_name} <span className="text-gray-400">dirujuk oleh</span> <span className="font-medium">{r.affiliate_name}</span></p>
                          <p className="text-xs text-gray-400 truncate">{r.customer_email || '—'} · {fmtDate(r.created_at)}</p>
                        </div>
                        <span className={`inline-flex h-6 px-2 items-center rounded-md text-[11px] font-medium shrink-0 ${r.subscription_created ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                          {r.subscription_created ? 'Melanggan' : 'Daftar sahaja'}
                        </span>
                        <span className="w-24 text-right text-sm tabular-nums text-gray-900 shrink-0">{n(r.commission_amount) ? rm(r.commission_amount) : <span className="text-gray-300">—</span>}</span>
                      </li>
                    ))}
                  </ul>
                )
              )}
            </section>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
