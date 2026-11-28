import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Mail, Phone, Briefcase, Clock, Settings, Shield, KeyRound, Activity, ChevronRight } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import {
  logoutAdmin,
  verifyAdminSession,
  getAdminProfile,
  getActiveSessionsCount,
  getAdminActivityLogs,
  AdminProfile as AdminProfileType,
  ActivityLog,
} from '../lib/adminAuth';

function daysSince(iso?: string | null) {
  if (!iso) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
}

function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'baru sahaja';
  if (m < 60) return `${m} minit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  return new Date(iso).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}

/* Simple admin profile: who you are, account safety, recent activity. Editing lives in Tetapan. */
export function AdminProfile() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<AdminProfileType | null>(null);
  const [sessions, setSessions] = useState(0);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const admin = await verifyAdminSession();
        if (!admin) {
          navigate('/admin/login');
          return;
        }
        const [p, s, l] = await Promise.all([
          getAdminProfile(admin.admin_id),
          getActiveSessionsCount(admin.admin_id),
          getAdminActivityLogs(admin.admin_id, 10, 0),
        ]);
        setProfile(p);
        setSessions(Number(s) || 0);
        setLogs(l);
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate]);

  async function handleLogout() {
    await logoutAdmin();
    navigate('/admin/login');
  }

  const pwAge = daysSince(profile?.last_password_change);
  const pwOld = pwAge !== null && pwAge > 90;
  const name = profile?.full_name || profile?.username || 'Admin';

  return (
    <AdminLayout title="Profil" breadcrumb="Sistem">
      <div className="max-w-3xl mx-auto">
        {loading ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-2xl img-skeleton" />)}</div>
        ) : profile && (
          <div className="space-y-4">
            {/* Identity */}
            <section className="rounded-2xl bg-white border border-gray-100 p-5 sm:p-6">
              <div className="flex items-center gap-4">
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="w-16 h-16 rounded-full object-cover" />
                ) : (
                  <span className="w-16 h-16 rounded-full bg-gray-900 text-white text-2xl font-semibold flex items-center justify-center">{name.charAt(0).toUpperCase()}</span>
                )}
                <div className="flex-1 min-w-0">
                  <h1 className="text-xl font-semibold text-gray-900 tracking-tight truncate">{name}</h1>
                  <p className="text-sm text-gray-500 truncate">@{profile.username}{profile.job_title ? ` · ${profile.job_title}` : ''}</p>
                </div>
                <button onClick={() => navigate('/admin/settings')} className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">
                  <Settings size={15} /> Edit
                </button>
              </div>

              <ul className="mt-5 grid sm:grid-cols-3 gap-2">
                {[
                  { icon: Mail, label: 'Emel', value: profile.email || '—' },
                  { icon: Phone, label: 'Telefon', value: profile.phone_number || '—' },
                  { icon: Briefcase, label: 'Jawatan', value: profile.job_title || '—' },
                ].map((r) => {
                  const Icon = r.icon;
                  return (
                    <li key={r.label} className="flex items-center gap-3 rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5 min-w-0">
                      <Icon size={15} className="text-gray-400 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[11px] text-gray-400">{r.label}</span>
                        <span className="block text-sm text-gray-900 truncate">{r.value}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Account safety */}
            <section className="rounded-2xl bg-white border border-gray-100 p-5 sm:p-6">
              <h2 className="text-[15px] font-semibold text-gray-900 mb-4">Akaun</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { icon: Clock, label: 'Log masuk terakhir', value: profile.last_login ? timeAgo(profile.last_login) : '—' },
                  { icon: Shield, label: 'Sesi aktif', value: String(sessions) },
                  { icon: KeyRound, label: 'Kata laluan ditukar', value: pwAge === null ? 'Belum' : pwAge === 0 ? 'Hari ini' : `${pwAge} hari lalu`, warn: pwOld },
                  { icon: Activity, label: 'Admin sejak', value: `${daysSince(profile.created_at) ?? 0} hari` },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className={`rounded-xl border px-3 py-2.5 ${s.warn ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-100'}`}>
                      <Icon size={14} className={s.warn ? 'text-amber-600' : 'text-gray-400'} />
                      <p className="text-sm font-semibold text-gray-900 mt-1.5 truncate">{s.value}</p>
                      <p className="text-[11px] text-gray-500">{s.label}</p>
                    </div>
                  );
                })}
              </div>
              {pwOld && (
                <button onClick={() => navigate('/admin/settings')} className="mt-3 w-full flex items-center justify-between rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-left text-sm text-amber-800">
                  Kata laluan dah lebih 90 hari. Tukar untuk keselamatan. <ChevronRight size={15} />
                </button>
              )}
            </section>

            {/* Activity */}
            <section className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
              <h2 className="px-5 sm:px-6 py-4 border-b border-gray-100 text-[15px] font-semibold text-gray-900">Aktiviti terkini</h2>
              {logs.length === 0 ? (
                <p className="px-6 py-8 text-center text-sm text-gray-400">Tiada aktiviti direkod</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {logs.map((l) => (
                    <li key={l.id} className="flex items-center gap-3 px-5 sm:px-6 py-3">
                      <span className="w-1.5 h-1.5 rounded-full bg-gray-300 shrink-0" />
                      <span className="flex-1 min-w-0 text-sm text-gray-700 truncate">{l.action_description}</span>
                      <span className="text-xs text-gray-400 shrink-0">{timeAgo(l.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="flex flex-col sm:flex-row gap-2">
              <button onClick={() => navigate('/admin/settings')} className="sm:hidden inline-flex items-center justify-center gap-2 h-11 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700">
                <Settings size={15} /> Edit akaun di Tetapan
              </button>
              <button onClick={handleLogout} className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-red-50 hover:text-red-600 hover:border-red-100 sm:ml-auto">
                <LogOut size={15} /> Log keluar
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
