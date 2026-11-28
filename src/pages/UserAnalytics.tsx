import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  UserPlus,
  Activity,
  Copy,
  CreditCard,
  Wallet,
  DollarSign,
  Sparkles,
  GraduationCap,
  ArrowUpRight,
  ArrowDownRight,
  AlertCircle,
  ChevronRight,
  Clock,
  Award,
} from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { supabase } from '../lib/supabase';
import { getStoredSessionToken } from '../lib/adminAuth';

type DayPoint = { d: string; n: number };

type PlatformAnalytics = {
  days: number;
  users: { total: number; new: number; new_prev: number; active: number; pending: number };
  signups_by_day: DayPoint[];
  copies: { all_time: number; period: number; prev: number };
  copies_by_day: DayPoint[];
  top_prompts: { id: string; title: string; category: string; image_url: string | null; n: number }[];
  categories: { category: string; n: number }[];
  subscriptions: {
    paid_active: number;
    new_paid: number;
    est_monthly_revenue: number;
    by_tier: { name: string; slug: string; price: number; n: number }[];
  };
  payouts: {
    affiliate_balance: number;
    contributor_balance: number;
    commissions_period: number;
    copy_earnings_period: number;
    withdrawals_pending: number;
    affiliates: number;
    contributors: number;
    referrals_period: number;
  };
  learning: { completions_period: number };
};

type PopularCourse = { content_id: string; title: string; category: string; completion_count: number; bookmark_count: number };
type TopLearner = { user_id: string; full_name: string; completion_count: number; total_watch_hours: number };

const RANGES = [
  { days: 7, label: '7 hari' },
  { days: 30, label: '30 hari' },
  { days: 90, label: '90 hari' },
];

const TABS = [
  { key: 'overview', label: 'Ringkasan' },
  { key: 'content', label: 'Kandungan' },
  { key: 'money', label: 'Kewangan' },
  { key: 'learning', label: 'Learning' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const n0 = (v: unknown) => {
  const x = typeof v === 'number' ? v : parseFloat(String(v ?? 0));
  return Number.isFinite(x) ? x : 0;
};
const fmt = (v: unknown) => Math.round(n0(v)).toLocaleString('en-US');
const rm = (v: unknown) => `RM${n0(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Delta({ now, prev }: { now: number; prev: number }) {
  if (!prev && !now) return <span className="text-xs text-gray-400">tiada perubahan</span>;
  if (!prev) return <span className="text-xs text-emerald-600">baru</span>;
  const pct = Math.round(((now - prev) / prev) * 100);
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${up ? 'text-emerald-600' : 'text-red-600'}`}>
      <Icon size={13} /> {Math.abs(pct)}% <span className="font-normal text-gray-400 ml-1">vs sebelum</span>
    </span>
  );
}

/* Single-series daily bar chart with a hover tooltip. One measure per chart, no dual axis. */
function DailyBars({ data, unit }: { data: DayPoint[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((p) => n0(p.n)));
  const total = data.reduce((s, p) => s + n0(p.n), 0);
  const label = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('ms-MY', { day: 'numeric', month: 'short' });

  if (!data.length) return <p className="text-sm text-gray-400 py-10 text-center">Tiada data</p>;

  return (
    <div>
      <div className="relative h-40">
        <div className="absolute inset-x-0 top-0 border-t border-dashed border-gray-100" />
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-gray-100" />
        <span className="absolute -top-2.5 right-0 text-[10px] text-gray-400 bg-white pl-1 tabular-nums">{fmt(max)}</span>
        <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
          {data.map((p, i) => {
            const h = (n0(p.n) / max) * 100;
            return (
              <div key={p.d} className="relative flex-1 h-full flex items-end" onMouseEnter={() => setHover(i)}>
                <div
                  className={`w-full rounded-t-[4px] transition-colors ${hover === i ? 'bg-gray-900' : 'bg-gray-300'}`}
                  style={{ height: `${n0(p.n) ? Math.max(h, 2) : 0}%` }}
                />
                {hover === i && (
                  <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-10 whitespace-nowrap rounded-lg bg-gray-900 text-white text-[11px] px-2 py-1 shadow-lg pointer-events-none">
                    <span className="font-semibold tabular-nums">{fmt(p.n)}</span> {unit} · {label(p.d)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex justify-between mt-2 text-[11px] text-gray-400">
        <span>{label(data[0].d)}</span>
        <span>Jumlah {fmt(total)}</span>
        <span>{label(data[data.length - 1].d)}</span>
      </div>
    </div>
  );
}

function Card({ title, action, children }: { title: string; action?: { label: string; onClick: () => void }; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
        {action && (
          <button onClick={action.onClick} className="inline-flex items-center gap-0.5 text-xs text-gray-500 hover:text-gray-900">
            {action.label} <ChevronRight size={13} />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function Kpi({ label, value, icon: Icon, foot }: { label: string; value: string; icon: typeof Users; foot?: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white border border-gray-100 p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[13px] text-gray-500">{label}</span>
        <Icon size={15} strokeWidth={1.75} className="text-gray-300" />
      </div>
      <p className="text-2xl font-semibold text-gray-900 tabular-nums tracking-tight">{value}</p>
      <div className="mt-1 min-h-[18px]">{foot}</div>
    </div>
  );
}

export function UserAnalytics() {
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState<TabKey>('overview');
  const [data, setData] = useState<PlatformAnalytics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [popularCourses, setPopularCourses] = useState<PopularCourse[]>([]);
  const [topLearners, setTopLearners] = useState<TopLearner[]>([]);
  const [learning, setLearning] = useState({ completions: 0, avgRate: 0, hours: 0 });

  useEffect(() => {
    load();
  }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  async function load() {
    setLoading(true);
    setError('');
    const token = getStoredSessionToken();
    const [platformRes, popularRes, learnersRes, completionsRes, rateRes, hoursRes] = await Promise.all([
      token
        ? supabase.rpc('admin_get_platform_analytics', { p_session_token: token, p_days: days })
        : Promise.resolve({ data: null, error: { message: 'Sesi admin tiada' } }),
      supabase.rpc('get_popular_courses', { limit_count: 5 }),
      supabase.rpc('get_top_learners', { limit_count: 5 }),
      supabase.rpc('get_total_course_completions'),
      supabase.rpc('get_average_completion_rate'),
      supabase.rpc('get_total_learning_hours'),
    ]);

    if (platformRes.error || !platformRes.data || platformRes.data.success === false) {
      setData(null);
      setError(
        platformRes.error?.message?.includes('function')
          ? 'Fungsi analitik belum dipasang. Jalankan migration 20261127110000_admin_platform_analytics.sql di Supabase.'
          : platformRes.data?.error || platformRes.error?.message || 'Gagal memuatkan analitik.'
      );
    } else {
      setData(platformRes.data as PlatformAnalytics);
    }

    setPopularCourses((popularRes.data as PopularCourse[]) || []);
    setTopLearners((learnersRes.data as TopLearner[]) || []);
    setLearning({ completions: n0(completionsRes.data), avgRate: n0(rateRes.data), hours: n0(hoursRes.data) });
    setLoading(false);
  }

  const catMax = useMemo(() => Math.max(1, ...(data?.categories || []).map((c) => n0(c.n))), [data]);
  const tierTotal = useMemo(() => (data?.subscriptions.by_tier || []).reduce((s, t) => s + n0(t.n), 0), [data]);
  const period = `${days} hari`;

  return (
    <AdminLayout title="Analitik" breadcrumb="Operasi" onRefresh={load} refreshing={loading}>
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header + filters (one row) */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Analitik</h1>
            <p className="text-sm text-gray-500 mt-0.5">Pantau pertumbuhan, penggunaan dan wang dalam {period} terakhir.</p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-gray-100 self-start">
            {RANGES.map((r) => (
              <button
                key={r.days}
                onClick={() => setDays(r.days)}
                className={`h-8 px-3 rounded-lg text-[13px] transition-colors ${
                  days === r.days ? 'bg-white text-gray-900 font-medium shadow-sm' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-1 border-b border-gray-100 overflow-x-auto scrollbar-hide">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`relative h-10 px-3 text-sm whitespace-nowrap transition-colors ${
                tab === t.key ? 'text-gray-900 font-medium' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              {t.label}
              {tab === t.key && <span className="absolute left-2 right-2 -bottom-px h-0.5 rounded-full bg-gray-900" />}
            </button>
          ))}
        </div>

        {error && tab !== 'learning' && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <AlertCircle size={17} className="shrink-0 mt-0.5" /> {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-2xl img-skeleton" />)}
            </div>
            <div className="h-64 rounded-2xl img-skeleton" />
          </div>
        ) : (
          <>
            {/* OVERVIEW */}
            {tab === 'overview' && data && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Kpi label="Pengguna baru" value={fmt(data.users.new)} icon={UserPlus} foot={<Delta now={n0(data.users.new)} prev={n0(data.users.new_prev)} />} />
                  <Kpi label="Pengguna aktif" value={fmt(data.users.active)} icon={Activity} foot={<span className="text-xs text-gray-400">log masuk dalam {period}</span>} />
                  <Kpi label="Salinan prompt" value={fmt(data.copies.period)} icon={Copy} foot={<Delta now={n0(data.copies.period)} prev={n0(data.copies.prev)} />} />
                  <Kpi label="Ahli berbayar" value={fmt(data.subscriptions.paid_active)} icon={CreditCard} foot={<span className="text-xs text-gray-400">+{fmt(data.subscriptions.new_paid)} dalam {period}</span>} />
                </div>

                <div className="grid lg:grid-cols-2 gap-3">
                  <Card title="Pendaftaran harian">
                    <div className="px-5 pt-6 pb-4"><DailyBars data={data.signups_by_day} unit="daftar" /></div>
                  </Card>
                  <Card title="Salinan prompt harian">
                    <div className="px-5 pt-6 pb-4"><DailyBars data={data.copies_by_day} unit="salinan" /></div>
                  </Card>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Jumlah pengguna', value: fmt(data.users.total), icon: Users, path: '/admin/users' },
                    { label: 'Menunggu kelulusan', value: fmt(data.users.pending), icon: Clock, path: '/admin/users' },
                    { label: 'Anggaran pendapatan bulanan', value: rm(data.subscriptions.est_monthly_revenue), icon: DollarSign, path: '' },
                  ].map((s) => {
                    const Icon = s.icon;
                    return (
                      <button
                        key={s.label}
                        onClick={() => s.path && navigate(s.path)}
                        className={`flex items-center gap-3 rounded-2xl bg-white border border-gray-100 px-4 py-3.5 text-left ${s.path ? 'hover:bg-gray-50 transition-colors' : 'cursor-default'}`}
                      >
                        <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center">
                          <Icon size={16} strokeWidth={1.75} className="text-gray-700" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs text-gray-500">{s.label}</span>
                          <span className="block text-base font-semibold text-gray-900 tabular-nums">{s.value}</span>
                        </span>
                        {s.path && <ChevronRight size={15} className="text-gray-300" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CONTENT */}
            {tab === 'content' && data && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Kpi label={`Salinan (${period})`} value={fmt(data.copies.period)} icon={Copy} foot={<Delta now={n0(data.copies.period)} prev={n0(data.copies.prev)} />} />
                  <Kpi label="Salinan semua masa" value={fmt(data.copies.all_time)} icon={Copy} />
                  <Kpi label="Contributor" value={fmt(data.payouts.contributors)} icon={Sparkles} />
                  <Kpi label={`Pendapatan contributor (${period})`} value={rm(data.payouts.copy_earnings_period)} icon={Wallet} foot={<span className="text-xs text-gray-400">RM10 / 1,000 salinan</span>} />
                </div>
                <div className="grid lg:grid-cols-2 gap-3">
                  <Card title={`Prompt paling disalin (${period})`} action={{ label: 'Urus prompt', onClick: () => navigate('/admin/content') }}>
                    {data.top_prompts.length === 0 ? (
                      <p className="px-5 py-10 text-center text-sm text-gray-400">Tiada salinan dalam tempoh ini</p>
                    ) : (
                      <ol className="divide-y divide-gray-100">
                        {data.top_prompts.map((p, i) => (
                          <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                            <span className="w-4 text-xs font-semibold text-gray-400 tabular-nums">{i + 1}</span>
                            <span className="relative w-9 h-9 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                              {p.image_url && <img src={p.image_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm text-gray-900 truncate">{p.title}</span>
                              <span className="block text-xs text-gray-400">{p.category}</span>
                            </span>
                            <span className="text-sm font-medium text-gray-900 tabular-nums">{fmt(p.n)}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Card>
                  <Card title={`Salinan ikut kategori (${period})`}>
                    <div className="px-5 py-4 space-y-3">
                      {data.categories.length === 0 && <p className="text-sm text-gray-400 text-center py-6">Tiada data</p>}
                      {data.categories.map((c) => (
                        <div key={c.category}>
                          <div className="flex items-center justify-between text-[13px] mb-1">
                            <span className="text-gray-700">{c.category}</span>
                            <span className="text-gray-500 tabular-nums">{fmt(c.n)}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                            <div className="h-full rounded-full bg-gray-900" style={{ width: `${Math.max((n0(c.n) / catMax) * 100, 3)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
              </div>
            )}

            {/* MONEY */}
            {tab === 'money' && data && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Kpi label="Anggaran pendapatan bulanan" value={rm(data.subscriptions.est_monthly_revenue)} icon={DollarSign} foot={<span className="text-xs text-gray-400">dari langganan aktif</span>} />
                  <Kpi label="Ahli berbayar" value={fmt(data.subscriptions.paid_active)} icon={CreditCard} foot={<span className="text-xs text-gray-400">+{fmt(data.subscriptions.new_paid)} dalam {period}</span>} />
                  <Kpi label="Perlu dibayar" value={rm(n0(data.payouts.affiliate_balance) + n0(data.payouts.contributor_balance))} icon={Wallet} foot={<span className="text-xs text-gray-400">baki affiliate + contributor</span>} />
                  <Kpi label="Pengeluaran menunggu" value={rm(data.payouts.withdrawals_pending)} icon={Clock} foot={<button onClick={() => navigate('/admin/withdrawals')} className="text-xs text-gray-600 hover:text-gray-900 underline underline-offset-2">Proses</button>} />
                </div>

                <div className="grid lg:grid-cols-2 gap-3">
                  <Card title="Ahli ikut pakej" action={{ label: 'Urus pengguna', onClick: () => navigate('/admin/users') }}>
                    <div className="px-5 py-4 space-y-3">
                      {data.subscriptions.by_tier.length === 0 && <p className="text-sm text-gray-400 text-center py-6">Tiada pakej berbayar</p>}
                      {data.subscriptions.by_tier.map((t) => (
                        <div key={t.slug}>
                          <div className="flex items-center justify-between text-[13px] mb-1">
                            <span className="text-gray-700">{t.name} <span className="text-gray-400">· {rm(t.price)}</span></span>
                            <span className="text-gray-500 tabular-nums">{fmt(t.n)} ahli</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                            <div className="h-full rounded-full bg-gray-900" style={{ width: `${tierTotal ? Math.max((n0(t.n) / tierTotal) * 100, n0(t.n) ? 3 : 0) : 0}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card title={`Program ganjaran (${period})`}>
                    <ul className="divide-y divide-gray-100">
                      {[
                        { label: 'Komisen affiliate dikreditkan', value: rm(data.payouts.commissions_period), icon: DollarSign, path: '/admin/affiliate-monitor' },
                        { label: 'Rujukan baru', value: fmt(data.payouts.referrals_period), icon: UserPlus, path: '/admin/affiliate-monitor' },
                        { label: 'Baki affiliate belum dibayar', value: rm(data.payouts.affiliate_balance), icon: Wallet, path: '/admin/withdrawals' },
                        { label: 'Pendapatan contributor (salinan)', value: rm(data.payouts.copy_earnings_period), icon: Sparkles, path: '/admin/contributor-monitor' },
                        { label: 'Baki contributor belum dibayar', value: rm(data.payouts.contributor_balance), icon: Wallet, path: '/admin/withdrawals' },
                      ].map((r) => {
                        const Icon = r.icon;
                        return (
                          <li key={r.label}>
                            <button onClick={() => navigate(r.path)} className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-gray-50 transition-colors">
                              <Icon size={15} strokeWidth={1.75} className="text-gray-400" />
                              <span className="flex-1 text-sm text-gray-700">{r.label}</span>
                              <span className="text-sm font-medium text-gray-900 tabular-nums">{r.value}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                </div>
                <p className="text-xs text-gray-400">
                  Anggaran pendapatan bulanan = jumlah harga pakej bagi langganan aktif (tidak termasuk pakej sekali bayar). Angka sebenar ada dalam Stripe.
                </p>
              </div>
            )}

            {/* LEARNING */}
            {tab === 'learning' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Kpi label={`Kursus selesai (${period})`} value={fmt(data?.learning.completions_period ?? 0)} icon={Award} />
                  <Kpi label="Kursus selesai (semua)" value={fmt(learning.completions)} icon={GraduationCap} />
                  <Kpi label="Purata siap" value={`${Math.round(learning.avgRate)}%`} icon={Activity} />
                  <Kpi label="Jam belajar" value={fmt(learning.hours)} icon={Clock} />
                </div>
                <div className="grid lg:grid-cols-2 gap-3">
                  <Card title="Kursus popular" action={{ label: 'Urus learning', onClick: () => navigate('/admin/learning') }}>
                    {popularCourses.length === 0 ? (
                      <p className="px-5 py-10 text-center text-sm text-gray-400">Tiada data</p>
                    ) : (
                      <ol className="divide-y divide-gray-100">
                        {popularCourses.map((c, i) => (
                          <li key={c.content_id} className="flex items-center gap-3 px-5 py-3">
                            <span className="w-4 text-xs font-semibold text-gray-400 tabular-nums">{i + 1}</span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-sm text-gray-900 truncate">{c.title}</span>
                              <span className="block text-xs text-gray-400">{c.category}</span>
                            </span>
                            <span className="text-xs text-gray-500 tabular-nums">{fmt(c.completion_count)} selesai</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Card>
                  <Card title="Pelajar terbaik">
                    {topLearners.length === 0 ? (
                      <p className="px-5 py-10 text-center text-sm text-gray-400">Tiada data</p>
                    ) : (
                      <ol className="divide-y divide-gray-100">
                        {topLearners.map((l) => (
                          <li key={l.user_id} className="flex items-center gap-3 px-5 py-3">
                            <span className="w-8 h-8 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold flex items-center justify-center">
                              {(l.full_name || '?').charAt(0).toUpperCase()}
                            </span>
                            <span className="flex-1 min-w-0 text-sm text-gray-900 truncate">{l.full_name}</span>
                            <span className="text-xs text-gray-500 tabular-nums">
                              {fmt(l.completion_count)} kursus · {n0(l.total_watch_hours).toFixed(1)} jam
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Card>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AdminLayout>
  );
}
