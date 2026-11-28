import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, FileText, Copy as CopyIcon, TrendingUp, Wallet, Search, ChevronRight, AlertCircle, Check, X, Loader2, Inbox, ChevronDown, Clock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getStoredSessionToken } from '../lib/adminAuth';
import { AdminLayout } from '../components/AdminLayout';

type Submission = {
  id: string;
  contributor_id: string;
  title: string;
  description: string | null;
  category: string;
  prompt_text: string | null;
  image_url: string | null;
  tags: string[] | null;
  status: string;
  admin_notes: string | null;
  created_at: string;
  contributor_email?: string;
  contributor_name?: string;
};
type Contributor = { user_id: string; name: string; email: string | null; created_at: string; prompts: number; total_copies: number; paid_copies: number; total_earnings: number; pending_earnings: number; paid_earnings: number; earned_30d: number };
type TopPrompt = { id: string; title: string; category: string; image_url: string | null; copy_count: number; contributor_paid_copies: number; contributor_earnings: number; contributor_name: string };
type Overview = {
  rate_per_1000: number;
  contributors: Contributor[];
  top_prompts: TopPrompt[];
  totals: { balance_owed: number; paid_out: number; paid_copies: number; earned_30d: number; published: number; pending_submissions: number; withdrawals_pending: number; withdrawals_pending_count: number };
};

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const rm = (v: unknown) => `RM${n(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const timeAgo = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d < 1) { const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000); return h < 1 ? 'baru sahaja' : `${h} jam lalu`; }
  return d < 30 ? `${d} hari lalu` : new Date(iso).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
};

const STATUS_META: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Menunggu', tone: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Diterbitkan', tone: 'bg-emerald-50 text-emerald-700' },
  published: { label: 'Diterbitkan', tone: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Ditolak', tone: 'bg-red-50 text-red-700' },
};

export default function AdminContributorMonitor() {
  const navigate = useNavigate();
  const [data, setData] = useState<Overview | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'review' | 'contributors' | 'prompts'>('review');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [query, setQuery] = useState('');
  const [processing, setProcessing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    load();
  }, []);

  function showToast(text: string, ok = true) {
    setToast({ text, ok });
    window.setTimeout(() => setToast(null), 2800);
  }

  async function load() {
    setLoading(true);
    setError('');
    const token = getStoredSessionToken();
    if (!token) {
      setError('Sesi admin tiada. Sila log masuk semula.');
      setLoading(false);
      return;
    }
    const [ovRes, subRes] = await Promise.all([
      supabase.rpc('admin_get_contributor_overview', { p_session_token: token }),
      supabase.rpc('admin_get_contributor_submissions', { p_session_token: token, p_status_filter: null }),
    ]);
    const ov = typeof ovRes.data === 'string' ? JSON.parse(ovRes.data) : ovRes.data;
    if (ovRes.error || !ov || ov.success === false) {
      setError(
        ovRes.error?.message?.includes('function')
          ? 'Fungsi pemantauan belum dipasang. Jalankan migration 20261127130000_admin_program_overviews.sql di Supabase.'
          : ov?.error || ovRes.error?.message || 'Gagal memuatkan data contributor.'
      );
      setData(null);
    } else {
      setData(ov as Overview);
    }
    setSubmissions(((subRes.data as Submission[]) || []).sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)));
    setLoading(false);
  }

  async function review(sub: Submission, status: 'approved' | 'rejected', notes: string | null) {
    setProcessing(sub.id);
    try {
      const token = getStoredSessionToken();
      if (!token) throw new Error('Sesi admin tiada. Sila log masuk semula.');
      const { data: res, error } = await supabase.rpc('admin_review_submission', {
        p_submission_id: sub.id,
        p_status: status,
        p_admin_feedback: notes,
        p_earning_amount: 0,
        p_session_token: token,
      });
      if (error) throw error;
      const r = typeof res === 'string' ? JSON.parse(res) : res;
      if (r && r.success === false) throw new Error(r.error || 'Gagal menyemak');
      setSubmissions((prev) => prev.map((s) => (s.id === sub.id ? { ...s, status, admin_notes: notes } : s)));
      setRejecting(null);
      setReason('');
      showToast(status === 'approved' ? `"${sub.title}" diterbitkan ke galeri` : `"${sub.title}" ditolak`);
      load();
    } catch (e: any) {
      showToast(e.message || 'Gagal menyemak', false);
    } finally {
      setProcessing(null);
    }
  }

  const q = query.trim().toLowerCase();
  const subs = useMemo(
    () =>
      submissions
        .filter((s) => statusFilter === 'all' || s.status === statusFilter || (statusFilter === 'approved' && s.status === 'published'))
        .filter((s) => !q || s.title.toLowerCase().includes(q) || (s.contributor_name || '').toLowerCase().includes(q) || (s.contributor_email || '').toLowerCase().includes(q)),
    [submissions, statusFilter, q]
  );
  const contributors = useMemo(() => (data?.contributors || []).filter((c) => !q || c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q)), [data, q]);
  const prompts = useMemo(() => (data?.top_prompts || []).filter((p) => !q || p.title.toLowerCase().includes(q) || p.contributor_name.toLowerCase().includes(q)), [data, q]);
  const pendingCount = submissions.filter((s) => s.status === 'pending').length;
  const rate = n(data?.rate_per_1000 || 10);

  const kpis = data
    ? [
        { label: 'Contributor', value: (data.contributors || []).length.toLocaleString('en-US'), hint: `${(data.contributors || []).filter((c) => n(c.prompts) > 0).length} ada prompt diterbitkan`, icon: Sparkles },
        { label: 'Prompt diterbitkan', value: n(data.totals.published).toLocaleString('en-US'), hint: `${pendingCount} menunggu semakan`, icon: FileText, warn: pendingCount > 0 },
        { label: 'Salinan dibayar', value: n(data.totals.paid_copies).toLocaleString('en-US'), hint: `RM${rate % 1 ? rate.toFixed(2) : rate} / 1,000 salinan`, icon: CopyIcon },
        { label: 'Pendapatan 30 hari', value: rm(data.totals.earned_30d), hint: 'dari salinan', icon: TrendingUp },
      ]
    : [];

  return (
    <AdminLayout title="Contributor" breadcrumb="Pengguna" onRefresh={load} refreshing={loading}>
      {toast && <div className={`fixed top-4 right-4 z-[80] rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg ${toast.ok ? 'bg-gray-900 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>}

      <div className="max-w-6xl mx-auto">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Contributor</h1>
          <p className="text-sm text-gray-500 mt-0.5">Semak prompt baru dan pantau salinan serta pendapatan setiap contributor.</p>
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
        ) : (
          <>
            {data && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                  {kpis.map((k) => {
                    const Icon = k.icon;
                    return (
                      <div key={k.label} className="rounded-2xl bg-white border border-gray-100 p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[13px] text-gray-500">{k.label}</span>
                          <Icon size={15} strokeWidth={1.75} className={k.warn ? 'text-amber-500' : 'text-gray-300'} />
                        </div>
                        <p className="text-2xl font-semibold text-gray-900 tabular-nums tracking-tight">{k.value}</p>
                        <p className={`text-xs mt-0.5 ${k.warn ? 'text-amber-600' : 'text-gray-400'}`}>{k.hint}</p>
                      </div>
                    );
                  })}
                </div>
                <button
                  onClick={() => navigate('/admin/withdrawals')}
                  className="w-full flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-white border border-gray-100 px-4 sm:px-5 py-3.5 mb-5 text-left hover:border-gray-200 transition-colors"
                >
                  <span className="flex items-center gap-3 flex-1">
                    <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center"><Wallet size={16} className="text-gray-700" /></span>
                    <span>
                      <span className="block text-sm font-medium text-gray-900">Baki contributor belum dibayar: {rm(data.totals.balance_owed)}</span>
                      <span className="block text-xs text-gray-500">Sudah dibayar {rm(data.totals.paid_out)} · {n(data.totals.withdrawals_pending_count)} permohonan pengeluaran menunggu ({rm(data.totals.withdrawals_pending)})</span>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-700">Proses pengeluaran <ChevronRight size={14} /></span>
                </button>
              </>
            )}

            <section className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-gray-100">
                <div className="inline-flex p-1 rounded-xl bg-gray-100 self-start overflow-x-auto max-w-full scrollbar-hide">
                  {([
                    ['review', 'Semakan', pendingCount],
                    ['contributors', 'Contributor', null],
                    ['prompts', 'Prompt teratas', null],
                  ] as const).map(([k, l, c]) => (
                    <button key={k} onClick={() => setTab(k)} className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors ${tab === k ? 'bg-white text-gray-900 font-medium shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
                      {l}
                      {c ? <span className="h-4 min-w-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-semibold inline-flex items-center justify-center">{c}</span> : null}
                    </button>
                  ))}
                </div>
                <div className="relative lg:ml-auto lg:w-64">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari tajuk atau contributor" className="w-full h-9 pl-9 pr-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100" />
                </div>
              </div>

              {tab === 'review' && (
                <>
                  <div className="flex gap-1.5 px-4 sm:px-5 pt-3 overflow-x-auto scrollbar-hide">
                    {([
                      ['pending', 'Menunggu'],
                      ['approved', 'Diterbitkan'],
                      ['rejected', 'Ditolak'],
                      ['all', 'Semua'],
                    ] as const).map(([k, l]) => (
                      <button key={k} onClick={() => setStatusFilter(k)} className={`h-8 px-3 rounded-full text-[13px] border shrink-0 transition-colors ${statusFilter === k ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                  {subs.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 px-5 py-12 text-sm text-gray-500">
                      {statusFilter === 'pending' ? <><Check size={20} className="text-emerald-500" /> Tiada prompt menunggu semakan.</> : <><Inbox size={20} className="text-gray-300" /> Tiada submission.</>}
                    </div>
                  ) : (
                    <ul className="divide-y divide-gray-100 mt-3">
                      {subs.map((s) => {
                        const st = STATUS_META[s.status] || STATUS_META.pending;
                        const open = expanded === s.id;
                        const busy = processing === s.id;
                        return (
                          <li key={s.id} className="px-4 sm:px-5 py-4">
                            <div className="flex gap-3.5">
                              <button onClick={() => setExpanded(open ? null : s.id)} className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                                {s.image_url && <img src={s.image_url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
                              </button>
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-semibold text-gray-900">{s.title}</span>
                                  <span className={`inline-flex h-5 px-1.5 items-center rounded-md text-[11px] font-medium ${st.tone}`}>{st.label}</span>
                                </div>
                                <p className="text-xs text-gray-400 mt-0.5">
                                  {s.contributor_name || 'Tanpa nama'} · {s.category} · <Clock size={10} className="inline -mt-0.5" /> {timeAgo(s.created_at)}
                                </p>
                                {s.description && <p className="text-sm text-gray-600 mt-1.5 line-clamp-2">{s.description}</p>}
                                <button onClick={() => setExpanded(open ? null : s.id)} className="mt-1.5 inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900">
                                  <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} /> {open ? 'Sembunyi prompt' : 'Lihat prompt'}
                                </button>
                                {open && (
                                  <div className="mt-2 rounded-xl bg-gray-50 border border-gray-100 p-3">
                                    <p className="text-[13px] font-mono text-gray-700 whitespace-pre-wrap leading-relaxed">{s.prompt_text || '—'}</p>
                                    {s.tags && s.tags.length > 0 && (
                                      <div className="flex flex-wrap gap-1 mt-2">{s.tags.map((t) => <span key={t} className="h-5 px-1.5 rounded bg-white border border-gray-200 text-[11px] text-gray-600 inline-flex items-center">{t}</span>)}</div>
                                    )}
                                  </div>
                                )}
                                {s.status === 'rejected' && s.admin_notes && <p className="mt-2 text-xs text-red-600">Sebab: {s.admin_notes}</p>}

                                {s.status === 'pending' && rejecting !== s.id && (
                                  <div className="flex gap-2 mt-3">
                                    <button onClick={() => review(s, 'approved', null)} disabled={busy} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50">
                                      {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Lulus & terbit
                                    </button>
                                    <button onClick={() => { setRejecting(s.id); setReason(''); }} disabled={busy} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:text-red-600">
                                      <X size={14} /> Tolak
                                    </button>
                                  </div>
                                )}
                                {rejecting === s.id && (
                                  <div className="mt-3 flex flex-col sm:flex-row gap-2">
                                    <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && reason.trim() && review(s, 'rejected', reason.trim())} placeholder="Sebab ditolak (dihantar kepada contributor)" className="flex-1 h-10 px-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100" />
                                    <div className="flex gap-2">
                                      <button onClick={() => review(s, 'rejected', reason.trim())} disabled={!reason.trim() || busy} className="h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-40">Tolak</button>
                                      <button onClick={() => setRejecting(null)} className="h-10 px-3 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Batal</button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}

              {tab === 'contributors' && (
                contributors.length === 0 ? <p className="px-5 py-12 text-center text-sm text-gray-500">Tiada contributor</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                          <th className="pl-5 pr-2 py-3 font-medium">Contributor</th>
                          <th className="px-3 py-3 font-medium text-right">Prompt</th>
                          <th className="px-3 py-3 font-medium text-right hidden sm:table-cell">Salinan dibayar</th>
                          <th className="px-3 py-3 font-medium text-right hidden md:table-cell">30 hari</th>
                          <th className="px-3 py-3 font-medium text-right hidden md:table-cell">Jumlah</th>
                          <th className="pl-3 pr-5 py-3 font-medium text-right">Baki</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {contributors.map((c, i) => (
                          <tr key={c.user_id} className="hover:bg-gray-50">
                            <td className="pl-5 pr-2 py-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="hidden sm:inline w-5 text-xs font-semibold text-gray-400 tabular-nums">{i + 1}</span>
                                <span className="w-9 h-9 rounded-full bg-gray-100 text-gray-600 text-sm font-semibold flex items-center justify-center shrink-0">{(c.name || '?').charAt(0).toUpperCase()}</span>
                                <span className="min-w-0">
                                  <span className="block font-medium text-gray-900 truncate max-w-[130px] sm:max-w-[180px]">{c.name}</span>
                                  <span className="block text-xs text-gray-400 truncate max-w-[130px] sm:max-w-[180px]">{c.email}</span>
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-gray-900">{n(c.prompts)}</td>
                            <td className="px-3 py-3 text-right hidden sm:table-cell">
                              <span className="tabular-nums text-gray-900">{n(c.paid_copies).toLocaleString('en-US')}</span>
                              <span className="block text-[11px] text-gray-400">{n(c.total_copies).toLocaleString('en-US')} jumlah</span>
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-gray-700 hidden md:table-cell">{rm(c.earned_30d)}</td>
                            <td className="px-3 py-3 text-right tabular-nums text-gray-700 hidden md:table-cell">{rm(c.total_earnings)}</td>
                            <td className="pl-3 pr-5 py-3 text-right">
                              <span className={`tabular-nums font-semibold ${n(c.pending_earnings) >= 50 ? 'text-emerald-600' : 'text-gray-900'}`}>{rm(c.pending_earnings)}</span>
                              {n(c.pending_earnings) >= 50 && <span className="block text-[11px] text-emerald-600">boleh dikeluarkan</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              )}

              {tab === 'prompts' && (
                prompts.length === 0 ? <p className="px-5 py-12 text-center text-sm text-gray-500">Belum ada prompt contributor dalam galeri</p> : (
                  <ul className="divide-y divide-gray-100">
                    {prompts.map((p, i) => (
                      <li key={p.id}>
                        <button onClick={() => navigate(`/prompt/${p.id}`)} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-gray-50">
                          <span className="w-5 text-xs font-semibold text-gray-400 tabular-nums">{i + 1}</span>
                          <span className="relative w-11 h-11 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                            {p.image_url && <img src={p.image_url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-medium text-gray-900 truncate">{p.title}</span>
                            <span className="block text-xs text-gray-400 truncate">{p.contributor_name} · {p.category} · {n(p.contributor_paid_copies).toLocaleString('en-US')} salinan dibayar</span>
                          </span>
                          <span className="text-sm font-semibold text-gray-900 tabular-nums">{rm(p.contributor_earnings)}</span>
                        </button>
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
