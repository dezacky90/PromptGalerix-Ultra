import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Sparkles, DollarSign, Clock, Search, Check, X, Loader2, ChevronRight, Inbox, Quote, ExternalLink } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { AdminLayout } from '../components/AdminLayout';

type UserWithRole = {
  id: string;
  email: string;
  full_name: string;
  user_role: string;
  role_assigned_at: string | null;
  created_at: string;
};

type RoleApplication = {
  id: string;
  user_id: string;
  requested_role: string;
  application_status: string;
  justification: string;
  experience?: string | null;
  portfolio_url?: string | null;
  created_at: string;
  user_email: string;
  user_name: string;
};

type RoleKey = 'all' | 'contributor' | 'affiliate' | 'user';

const ROLE_META: Record<string, { label: string; tone: string; icon: typeof Users }> = {
  contributor: { label: 'Contributor', tone: 'bg-amber-50 text-amber-700', icon: Sparkles },
  affiliate: { label: 'Affiliate', tone: 'bg-emerald-50 text-emerald-700', icon: DollarSign },
  user: { label: 'Pengguna', tone: 'bg-gray-100 text-gray-600', icon: Users },
};
const roleMeta = (r?: string) => ROLE_META[r || 'user'] || ROLE_META.user;

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return m <= 1 ? 'baru sahaja' : `${m} minit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  return new Date(iso).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function RoleManagement() {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [applications, setApplications] = useState<RoleApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleKey>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(30);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  function showToast(text: string, ok = true) {
    setToast({ text, ok });
    window.setTimeout(() => setToast(null), 2800);
  }

  async function loadData() {
    setLoading(true);
    try {
      // Preferred: one admin RPC (works even though admins are not Supabase Auth users)
      const token = localStorage.getItem('admin_session_token');
      if (token) {
        const { data, error } = await supabase.rpc('admin_get_role_overview', { p_session_token: token });
        const res = typeof data === 'string' ? JSON.parse(data) : data;
        if (!error && res && res.success !== false && Array.isArray(res.users)) {
          setUsers(res.users as UserWithRole[]);
          setApplications((res.applications || []) as RoleApplication[]);
          return;
        }
      }

      // Fallback: direct table reads (needs RLS that allows it)
      const [usersResult, applicationsResult] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('id, email, full_name, user_role, role_assigned_at, created_at')
          .order('created_at', { ascending: false }),
        supabase
          .from('role_applications')
          .select('*')
          .eq('application_status', 'pending')
          .order('created_at', { ascending: false }),
      ]);

      const list = (usersResult.data || []) as UserWithRole[];
      setUsers(list);

      if (applicationsResult.data) {
        const byId = new Map(list.map((u) => [u.id, u]));
        const withInfo = await Promise.all(
          applicationsResult.data.map(async (app: any) => {
            let u = byId.get(app.user_id);
            if (!u) {
              const { data } = await supabase.from('user_profiles').select('email, full_name').eq('id', app.user_id).maybeSingle();
              u = data as any;
            }
            return { ...app, user_email: u?.email || '—', user_name: u?.full_name || 'Tanpa nama' };
          })
        );
        setApplications(withInfo);
      }
    } catch (error) {
      console.error('Error loading data:', error);
      showToast('Gagal memuatkan data', false);
    } finally {
      setLoading(false);
    }
  }

  async function reviewApplication(app: RoleApplication, status: 'approved' | 'rejected', notes: string) {
    setProcessing(app.id);
    try {
      const adminToken = localStorage.getItem('admin_session_token');
      if (!adminToken) throw new Error('Sesi admin tiada. Sila log masuk semula.');

      const { data, error } = await supabase.rpc('admin_review_application', {
        p_application_id: app.id,
        p_status: status,
        p_review_notes: notes,
        p_session_token: adminToken,
      });
      if (error) throw error;
      const result = typeof data === 'string' ? JSON.parse(data) : data;
      if (result && result.success === false) throw new Error(result.error || 'Gagal menyemak permohonan');

      setApplications((prev) => prev.filter((a) => a.id !== app.id));
      if (status === 'approved') {
        setUsers((prev) => prev.map((u) => (u.id === app.user_id ? { ...u, user_role: app.requested_role, role_assigned_at: new Date().toISOString() } : u)));
      }
      setRejecting(null);
      setRejectReason('');
      showToast(status === 'approved' ? `${app.user_name} kini ${roleMeta(app.requested_role).label}` : `Permohonan ${app.user_name} ditolak`);
      loadData();
    } catch (error: any) {
      showToast(error.message || 'Gagal menyemak permohonan', false);
    } finally {
      setProcessing(null);
    }
  }

  async function assignRole(user: UserWithRole, role: string) {
    if (role === (user.user_role || 'user')) return;
    setProcessing(user.id);
    try {
      const adminToken = localStorage.getItem('admin_session_token');
      if (!adminToken) throw new Error('Sesi admin tiada. Sila log masuk semula.');

      const { data: adminData } = await supabase.from('admin_users').select('id').limit(1).maybeSingle();
      if (!adminData) throw new Error('Akaun admin tidak dijumpai');

      const { data, error } = await supabase.rpc('assign_user_role', {
        p_user_id: user.id,
        p_role: role,
        p_assigned_by: adminData.id,
      });
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.message || 'Gagal menukar peranan');

      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, user_role: role, role_assigned_at: new Date().toISOString() } : u)));
      showToast(`${user.full_name || user.email} kini ${roleMeta(role).label}`);
    } catch (error: any) {
      showToast(error.message || 'Gagal menukar peranan', false);
    } finally {
      setProcessing(null);
    }
  }

  const stats = useMemo(
    () => ({
      contributor: users.filter((u) => u.user_role === 'contributor').length,
      affiliate: users.filter((u) => u.user_role === 'affiliate').length,
      user: users.filter((u) => !u.user_role || u.user_role === 'user').length,
      recent: users.filter((u) => u.role_assigned_at && Date.now() - new Date(u.role_assigned_at).getTime() < 30 * 86400000 && u.user_role && u.user_role !== 'user').length,
    }),
    [users]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => roleFilter === 'all' || (u.user_role || 'user') === roleFilter)
      .filter((u) => !q || u.email?.toLowerCase().includes(q) || u.full_name?.toLowerCase().includes(q))
      .sort((a, b) => {
        // people with a role first, newest assignment on top
        const ra = a.user_role && a.user_role !== 'user' ? 1 : 0;
        const rb = b.user_role && b.user_role !== 'user' ? 1 : 0;
        if (ra !== rb) return rb - ra;
        return new Date(b.role_assigned_at || b.created_at).getTime() - new Date(a.role_assigned_at || a.created_at).getTime();
      });
  }, [users, roleFilter, query]);

  const kpis = [
    { key: 'contributor' as RoleKey, label: 'Contributor', value: stats.contributor, icon: Sparkles, link: '/admin/contributor-monitor', linkLabel: 'Pantau' },
    { key: 'affiliate' as RoleKey, label: 'Affiliate', value: stats.affiliate, icon: DollarSign, link: '/admin/affiliate-monitor', linkLabel: 'Pantau' },
    { key: 'user' as RoleKey, label: 'Pengguna biasa', value: stats.user, icon: Users },
  ];

  return (
    <AdminLayout title="Peranan" breadcrumb="Pengguna" onRefresh={loadData} refreshing={loading}>
      {toast && (
        <div className={`fixed top-4 right-4 z-[80] rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg ${toast.ok ? 'bg-gray-900 text-white' : 'bg-red-600 text-white'}`}>{toast.text}</div>
      )}

      <div className="max-w-6xl mx-auto">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Peranan</h1>
          <p className="text-sm text-gray-500 mt-0.5">Semak permohonan dan tetapkan siapa jadi Contributor atau Affiliate.</p>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <div className={`rounded-2xl border p-4 ${applications.length ? 'bg-amber-50 border-amber-200' : 'bg-white border-gray-100'}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[13px] ${applications.length ? 'text-amber-800' : 'text-gray-500'}`}>Permohonan menunggu</span>
              <Clock size={15} strokeWidth={1.75} className={applications.length ? 'text-amber-600' : 'text-gray-300'} />
            </div>
            <p className="text-2xl font-semibold text-gray-900 tabular-nums">{applications.length}</p>
            <p className="text-xs mt-0.5 text-gray-500">{stats.recent} peranan baru dalam 30 hari</p>
          </div>
          {kpis.map((k) => {
            const Icon = k.icon;
            const active = roleFilter === k.key;
            return (
              <div key={k.key} className={`rounded-2xl bg-white border p-4 transition-colors ${active ? 'border-gray-900' : 'border-gray-100'}`}>
                <button onClick={() => setRoleFilter(active ? 'all' : k.key)} className="block w-full text-left">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[13px] text-gray-500">{k.label}</span>
                    <Icon size={15} strokeWidth={1.75} className="text-gray-300" />
                  </div>
                  <p className="text-2xl font-semibold text-gray-900 tabular-nums">{k.value.toLocaleString('en-US')}</p>
                </button>
                {k.link ? (
                  <button onClick={() => navigate(k.link!)} className="mt-0.5 inline-flex items-center gap-0.5 text-xs text-gray-500 hover:text-gray-900">
                    {k.linkLabel} <ChevronRight size={12} />
                  </button>
                ) : (
                  <p className="text-xs mt-0.5 text-gray-400">tiada peranan khas</p>
                )}
              </div>
            );
          })}
        </div>

        {/* Pending applications */}
        <section className="rounded-2xl bg-white border border-gray-100 overflow-hidden mb-5">
          <div className="flex items-center gap-2 px-5 py-4 border-b border-gray-100">
            <Inbox size={16} className="text-gray-400" />
            <h2 className="text-[15px] font-semibold text-gray-900">Permohonan menunggu</h2>
            {applications.length > 0 && (
              <span className="h-5 min-w-5 px-1.5 rounded-full bg-gray-900 text-white text-[11px] font-semibold inline-flex items-center justify-center">{applications.length}</span>
            )}
          </div>
          {loading ? (
            <div className="p-5"><div className="h-20 rounded-xl img-skeleton" /></div>
          ) : applications.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-5 text-sm text-gray-600">
              <Check size={18} className="text-emerald-500" /> Tiada permohonan untuk disemak.
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {applications.map((app) => {
                const rm = roleMeta(app.requested_role);
                const RIcon = rm.icon;
                const busy = processing === app.id;
                return (
                  <li key={app.id} className="px-5 py-4">
                    <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                      <span className="hidden sm:flex w-10 h-10 rounded-full bg-gray-100 text-gray-700 font-semibold items-center justify-center shrink-0">
                        {(app.user_name || '?').charAt(0).toUpperCase()}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900">{app.user_name}</span>
                          <span className="text-xs text-gray-400">mohon jadi</span>
                          <span className={`inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium ${rm.tone}`}>
                            <RIcon size={11} /> {rm.label}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">{app.user_email} · {timeAgo(app.created_at)}</p>
                        {app.justification && (
                          <div className="mt-2.5 flex gap-2 rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5">
                            <Quote size={13} className="text-gray-300 shrink-0 mt-0.5" />
                            <p className="text-sm text-gray-700 leading-relaxed">{app.justification}</p>
                          </div>
                        )}
                        {(app.experience || app.portfolio_url) && (
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                            {app.experience && <span><span className="text-gray-400">Pengalaman:</span> {app.experience}</span>}
                            {app.portfolio_url && (
                              <a href={app.portfolio_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-gray-700 hover:text-gray-900 underline underline-offset-2">
                                <ExternalLink size={12} /> Portfolio
                              </a>
                            )}
                          </div>
                        )}
                        {rejecting === app.id && (
                          <div className="mt-3 flex flex-col sm:flex-row gap-2">
                            <input
                              autoFocus
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && rejectReason.trim() && reviewApplication(app, 'rejected', rejectReason.trim())}
                              placeholder="Sebab ditolak (dihantar kepada pemohon)"
                              className="flex-1 h-10 px-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100"
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => reviewApplication(app, 'rejected', rejectReason.trim())}
                                disabled={!rejectReason.trim() || busy}
                                className="h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-40"
                              >
                                Tolak
                              </button>
                              <button onClick={() => { setRejecting(null); setRejectReason(''); }} className="h-10 px-3 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Batal</button>
                            </div>
                          </div>
                        )}
                      </div>
                      {rejecting !== app.id && (
                        <div className="flex gap-2 sm:shrink-0">
                          <button
                            onClick={() => reviewApplication(app, 'approved', 'Permohonan diluluskan')}
                            disabled={busy}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
                          >
                            {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Lulus
                          </button>
                          <button
                            onClick={() => { setRejecting(app.id); setRejectReason(''); }}
                            disabled={busy}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:text-red-600 disabled:opacity-50"
                          >
                            <X size={14} /> Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* All users & roles */}
        <section className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 px-5 py-4 border-b border-gray-100">
            <h2 className="text-[15px] font-semibold text-gray-900 lg:mr-auto">Semua pengguna</h2>
            <div className="inline-flex p-1 rounded-xl bg-gray-100 self-start overflow-x-auto scrollbar-hide max-w-full">
              {([
                ['all', 'Semua'],
                ['contributor', 'Contributor'],
                ['affiliate', 'Affiliate'],
                ['user', 'Pengguna'],
              ] as [RoleKey, string][]).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => { setRoleFilter(k); setLimit(30); }}
                  className={`h-8 px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors ${roleFilter === k ? 'bg-white text-gray-900 font-medium shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="relative lg:w-64">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); setLimit(30); }}
                placeholder="Cari nama atau emel"
                className="w-full h-9 pl-9 pr-3 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-5 space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 rounded-xl img-skeleton" />)}</div>
          ) : filtered.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-gray-500">Tiada pengguna dijumpai</p>
          ) : (
            <>
              <ul className="divide-y divide-gray-100">
                {filtered.slice(0, limit).map((u) => {
                  const current = u.user_role || 'user';
                  const rm = roleMeta(current);
                  const busy = processing === u.id;
                  return (
                    <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                      <span className="w-9 h-9 rounded-full bg-gray-100 text-gray-600 text-sm font-semibold flex items-center justify-center shrink-0">
                        {(u.full_name || u.email || '?').charAt(0).toUpperCase()}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900 truncate">{u.full_name || 'Tanpa nama'}</span>
                          <span className={`hidden sm:inline-flex h-5 px-1.5 items-center rounded-md text-[11px] font-medium ${rm.tone}`}>{rm.label}</span>
                        </div>
                        <p className="text-xs text-gray-400 truncate">
                          {u.email}
                          {current !== 'user' && u.role_assigned_at ? ` · sejak ${timeAgo(u.role_assigned_at)}` : ''}
                        </p>
                      </div>
                      <div className="relative shrink-0">
                        {busy && <Loader2 size={14} className="absolute -left-5 top-1/2 -translate-y-1/2 animate-spin text-gray-400" />}
                        <select
                          value={current}
                          onChange={(e) => assignRole(u, e.target.value)}
                          disabled={busy}
                          className="h-9 pl-3 pr-8 bg-white border border-gray-200 rounded-xl text-[13px] text-gray-700 outline-none focus:border-gray-400 disabled:opacity-50"
                          aria-label={`Peranan ${u.full_name || u.email}`}
                        >
                          <option value="user">Pengguna</option>
                          <option value="contributor">Contributor</option>
                          <option value="affiliate">Affiliate</option>
                        </select>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100 text-xs text-gray-500">
                <span>{Math.min(limit, filtered.length)} daripada {filtered.length.toLocaleString('en-US')}</span>
                {filtered.length > limit && (
                  <button onClick={() => setLimit((l) => l + 30)} className="font-medium text-gray-900 hover:underline underline-offset-4">Tunjuk lagi</button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
