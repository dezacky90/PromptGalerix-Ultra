import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User, Lock, Bell, Save, AlertCircle, CheckCircle, Percent,
  Link as LinkIcon, Puzzle, Package, Zap, Sparkles, Star, Crown, Target
} from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import {
  verifyAdminSession,
  getAdminProfile,
  updateAdminProfile,
  updateAdminPassword,
  getAdminPreferences,
  updateAdminPreferences,
  getStoredSessionToken,
  AdminProfile as AdminProfileType,
  AdminPreferences
} from '../lib/adminAuth';
import { supabase } from '../lib/supabase';

interface CustomButton {
  id: string;
  title: string;
  url: string;
  icon_name: string;
  display_order: number;
  is_active: boolean;
}


/* Defined outside the page so inputs keep focus while typing */
function Card({ id, title, desc, children }: { id: string; title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl bg-white border border-gray-100 p-5 sm:p-6">
      <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
      {desc && <p className="text-xs text-gray-500 mt-0.5 mb-5">{desc}</p>}
      {!desc && <div className="mb-5" />}
      {children}
    </section>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-gray-200'}`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </button>
  );
}


export function AdminSettings() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<AdminProfileType | null>(null);
  const [preferences, setPreferences] = useState<AdminPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [bio, setBio] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [customButtons, setCustomButtons] = useState<CustomButton[]>([]);
  const [reward, setReward] = useState({ affiliatePercent: '20', recurring: true, contributorRate: '10' });

  async function loadReward() {
    const { data } = await supabase
      .from('site_settings')
      .select('affiliate_commission_percent, affiliate_commission_recurring, contributor_rate_per_1000_copies')
      .limit(1)
      .maybeSingle();
    if (data) {
      setReward({
        affiliatePercent: String(Number(data.affiliate_commission_percent ?? 20)),
        recurring: data.affiliate_commission_recurring ?? true,
        contributorRate: String(Number(data.contributor_rate_per_1000_copies ?? 10)),
      });
    }
  }

  async function handleSaveReward() {
    setSaving(true);
    setMessage(null);
    const { data, error } = await supabase.rpc('admin_update_reward_settings', {
      p_session_token: getStoredSessionToken() || '',
      p_affiliate_percent: Number(reward.affiliatePercent),
      p_affiliate_recurring: reward.recurring,
      p_contributor_rate: Number(reward.contributorRate),
    });
    setSaving(false);
    const res = typeof data === 'string' ? JSON.parse(data) : data;
    if (error || (res && res.success === false)) {
      setMessage({ type: 'error', text: res?.error || error?.message || 'Gagal menyimpan kadar' });
    } else {
      setMessage({ type: 'success', text: 'Kadar ganjaran disimpan' });
      setTimeout(() => setMessage(null), 3000);
    }
  }

  useEffect(() => {
    loadData();
    loadCustomButtons();
    loadReward();
  }, []);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setEmail(profile.email || '');
      setPhone(profile.phone_number || '');
      setDepartment(profile.department || '');
      setJobTitle(profile.job_title || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  async function loadData() {
    const adminUser = await verifyAdminSession();
    if (!adminUser) {
      navigate('/admin/login');
      return;
    }

    const [profileData, prefsData] = await Promise.all([
      getAdminProfile(adminUser.admin_id),
      getAdminPreferences(adminUser.admin_id),
    ]);

    setProfile(profileData);
    setPreferences(prefsData || {
      theme_preference: 'system',
      notification_email: true,
      notification_browser: true,
      dashboard_layout: 'default',
      language_preference: 'en',
      timezone: 'UTC',
      items_per_page: 20
    });
    setLoading(false);
  }

  async function handleSaveProfile() {
    if (!profile) return;

    setSaving(true);
    setMessage(null);

    const result = await updateAdminProfile(profile.id, {
      full_name: fullName,
      email: email,
      phone_number: phone,
      department: department,
      job_title: jobTitle,
      bio: bio
    });

    setSaving(false);
    setMessage({
      type: result.success ? 'success' : 'error',
      text: result.message
    });

    if (result.success) {
      await loadData();
      setTimeout(() => setMessage(null), 3000);
    }
  }

  async function handleChangePassword() {
    if (!profile) return;

    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Kata laluan tidak sepadan' });
      return;
    }

    if (newPassword.length < 6) {
      setMessage({ type: 'error', text: 'Kata laluan mesti sekurang-kurangnya 6 aksara' });
      return;
    }

    setSaving(true);
    setMessage(null);

    const result = await updateAdminPassword(profile.id, currentPassword, newPassword);

    setSaving(false);
    setMessage({
      type: result.success ? 'success' : 'error',
      text: result.message
    });

    if (result.success) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setMessage(null), 3000);
    }
  }

  async function handleSavePreferences() {
    if (!profile || !preferences) return;

    setSaving(true);
    setMessage(null);

    const result = await updateAdminPreferences(profile.id, preferences);

    setSaving(false);
    setMessage({
      type: result.success ? 'success' : 'error',
      text: result.message
    });

    if (result.success) {
      setTimeout(() => setMessage(null), 3000);
    }
  }








  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </AdminLayout>
    );
  }

  if (!profile) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <p className="text-gray-500">Failed to load settings</p>
        </div>
      </AdminLayout>
    );
  }

  async function loadCustomButtons() {
    try {
      const { data, error } = await supabase
        .from('custom_profile_buttons')
        .select('*')
        .order('display_order', { ascending: true });

      if (error) throw error;
      setCustomButtons(data || []);
    } catch (error) {
      console.error('Error loading custom buttons:', error);
      setMessage({ type: 'error', text: 'Gagal memuatkan butang' });
    }
  }

  async function handleSaveCustomButton(buttonId: string, title: string, url: string, iconName: string, isActive: boolean) {
    setSaving(true);
    setMessage(null);

    try {
      const { error } = await supabase.rpc('update_custom_profile_button', {
        p_button_id: buttonId,
        p_title: title,
        p_url: url,
        p_icon_name: iconName,
        p_is_active: isActive
      });

      if (error) throw error;

      await loadCustomButtons();
      setMessage({ type: 'success', text: 'Butang disimpan' });
      setTimeout(() => setMessage(null), 3000);
    } catch (error: any) {
      console.error('Error updating custom button:', error);
      setMessage({ type: 'error', text: error.message || 'Gagal menyimpan butang' });
    } finally {
      setSaving(false);
    }
  }

  const sections = [
    { id: 'akaun', label: 'Akaun', icon: User },
    { id: 'kata-laluan', label: 'Kata laluan', icon: Lock },
    { id: 'ganjaran', label: 'Kadar ganjaran', icon: Percent },
    { id: 'butang', label: 'Butang profil', icon: LinkIcon },
    { id: 'notifikasi', label: 'Notifikasi', icon: Bell },
  ];

  const field = 'w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100 transition-shadow';
  const label = 'block text-[13px] font-medium text-gray-700 mb-1.5';
  const btn = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-50 transition-colors';

  if (loading) {
    return (
      <AdminLayout title="Tetapan" breadcrumb="Sistem">
        <div className="max-w-5xl mx-auto space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-40 rounded-2xl img-skeleton" />)}</div>
      </AdminLayout>
    );
  }


  return (
    <AdminLayout title="Tetapan" breadcrumb="Sistem">
      {message && (
        <div className={`fixed top-4 right-4 z-[80] flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg ${message.type === 'success' ? 'bg-gray-900 text-white' : 'bg-red-600 text-white'}`}>
          {message.type === 'success' ? <CheckCircle size={15} /> : <AlertCircle size={15} />} {message.text}
        </div>
      )}

      <div className="max-w-5xl mx-auto">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Tetapan</h1>
          <p className="text-sm text-gray-500 mt-0.5">Akaun admin, kadar ganjaran dan butang profil.</p>
        </div>

        <div className="grid lg:grid-cols-[200px,1fr] gap-6">
          <nav className="hidden lg:block">
            <div className="sticky top-4 space-y-0.5">
              {sections.map((s) => {
                const Icon = s.icon;
                return (
                  <a key={s.id} href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] text-gray-600 hover:bg-white hover:text-gray-900">
                    <Icon size={15} className="text-gray-400" /> {s.label}
                  </a>
                );
              })}
            </div>
          </nav>

          <div className="space-y-4 min-w-0">
            <Card id="akaun" title="Akaun" desc="Maklumat anda sebagai admin.">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>Nama pengguna</label>
                  <input value={profile?.username || ''} disabled className={`${field} bg-gray-50 text-gray-500`} />
                </div>
                <div>
                  <label className={label} htmlFor="as-name">Nama penuh</label>
                  <input id="as-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={field} />
                </div>
                <div>
                  <label className={label} htmlFor="as-email">Emel</label>
                  <input id="as-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
                </div>
                <div>
                  <label className={label} htmlFor="as-phone">Telefon</label>
                  <input id="as-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="012-345 6789" className={field} />
                </div>
                <div className="sm:col-span-2">
                  <label className={label} htmlFor="as-job">Jawatan</label>
                  <input id="as-job" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="cth. Pengasas" className={field} />
                </div>
              </div>
              <div className="flex justify-end mt-5">
                <button onClick={handleSaveProfile} disabled={saving} className={btn}><Save size={15} /> Simpan</button>
              </div>
            </Card>

            <Card id="kata-laluan" title="Kata laluan" desc="Sekurang-kurangnya 6 aksara.">
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className={label} htmlFor="as-cur">Semasa</label>
                  <input id="as-cur" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" className={field} />
                </div>
                <div>
                  <label className={label} htmlFor="as-new">Baru</label>
                  <input id="as-new" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" className={field} />
                </div>
                <div>
                  <label className={label} htmlFor="as-conf">Sahkan</label>
                  <input id="as-conf" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" className={`${field} ${confirmPassword && confirmPassword !== newPassword ? '!border-red-300' : ''}`} />
                </div>
              </div>
              <div className="flex justify-end mt-5">
                <button onClick={handleChangePassword} disabled={saving || !currentPassword || !newPassword || newPassword !== confirmPassword} className={btn}><Lock size={15} /> Tukar kata laluan</button>
              </div>
            </Card>

            <Card id="ganjaran" title="Kadar ganjaran" desc="Berapa affiliate dan contributor dibayar. Perubahan berkuat kuasa serta-merta untuk bayaran seterusnya.">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-gray-100 p-4">
                  <p className="text-sm font-medium text-gray-900">Affiliate</p>
                  <p className="text-xs text-gray-500 mb-3">Komisen daripada setiap bayaran langganan rujukan.</p>
                  <label className={label} htmlFor="as-aff">Peratus komisen</label>
                  <div className="relative">
                    <input id="as-aff" type="number" min={0} max={100} step={1} value={reward.affiliatePercent} onChange={(e) => setReward({ ...reward, affiliatePercent: e.target.value })} className={`${field} pr-9`} />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">%</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 mt-3">
                    <span>
                      <span className="block text-[13px] text-gray-700">Termasuk pembaharuan</span>
                      <span className="block text-[11px] text-gray-400">{reward.recurring ? 'Dibayar setiap kali rujukan memperbaharui' : 'Bayaran pertama sahaja'}</span>
                    </span>
                    <Toggle checked={reward.recurring} onChange={(v) => setReward({ ...reward, recurring: v })} />
                  </div>
                </div>
                <div className="rounded-xl border border-gray-100 p-4">
                  <p className="text-sm font-medium text-gray-900">Contributor</p>
                  <p className="text-xs text-gray-500 mb-3">Bayaran ikut salinan prompt oleh pengguna lain.</p>
                  <label className={label} htmlFor="as-con">RM setiap 1,000 salinan</label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400">RM</span>
                    <input id="as-con" type="number" min={0} step={0.5} value={reward.contributorRate} onChange={(e) => setReward({ ...reward, contributorRate: e.target.value })} className={`${field} pl-11`} />
                  </div>
                  <p className="text-[11px] text-gray-400 mt-2">= RM{(Number(reward.contributorRate || 0) / 1000).toFixed(3)} setiap salinan</p>
                </div>
              </div>
              <div className="flex justify-end mt-5">
                <button onClick={handleSaveReward} disabled={saving} className={btn}><Save size={15} /> Simpan kadar</button>
              </div>
            </Card>

            <Card id="butang" title="Butang profil pengguna" desc="Pautan tambahan yang dipaparkan di halaman profil pengguna.">
              {customButtons.length === 0 ? (
                <p className="text-sm text-gray-400">Tiada butang.</p>
              ) : (
                <div className="space-y-2">
                  {customButtons.map((b) => <CustomButtonEditor key={b.id} button={b} onSave={handleSaveCustomButton} saving={saving} />)}
                </div>
              )}
            </Card>

            {preferences && (
              <Card id="notifikasi" title="Notifikasi">
                <div className="divide-y divide-gray-100">
                  {[
                    { key: 'notification_email' as const, title: 'Emel', desc: 'Terima ringkasan dan amaran melalui emel' },
                    { key: 'notification_browser' as const, title: 'Pelayar', desc: 'Tunjuk notifikasi semasa panel admin dibuka' },
                  ].map((n) => (
                    <div key={n.key} className="flex items-center justify-between gap-4 py-3 first:pt-0">
                      <span>
                        <span className="block text-sm text-gray-900">{n.title}</span>
                        <span className="block text-xs text-gray-500">{n.desc}</span>
                      </span>
                      <Toggle checked={!!preferences[n.key]} onChange={(v) => setPreferences({ ...preferences, [n.key]: v })} />
                    </div>
                  ))}
                </div>
                <div className="flex justify-end mt-4">
                  <button onClick={handleSavePreferences} disabled={saving} className={btn}><Save size={15} /> Simpan</button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

const ICONS: Record<string, typeof LinkIcon> = { Link: LinkIcon, Puzzle, Package, Zap, Sparkles, Star, Crown, Target };

function CustomButtonEditor({ button, onSave, saving }: { button: CustomButton; onSave: (id: string, title: string, url: string, icon: string, active: boolean) => void; saving: boolean }) {
  const [title, setTitle] = useState(button.title);
  const [url, setUrl] = useState(button.url);
  const [iconName, setIconName] = useState(button.icon_name);
  const [isActive, setIsActive] = useState(button.is_active);
  const [open, setOpen] = useState(false);
  const changed = title !== button.title || url !== button.url || iconName !== button.icon_name || isActive !== button.is_active;
  const Icon = ICONS[iconName] || LinkIcon;
  const f = 'w-full h-10 px-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100';

  return (
    <div className="rounded-xl border border-gray-100">
      <div className="flex items-center gap-3 px-3.5 py-2.5">
        <span className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0"><Icon size={15} className="text-gray-700" /></span>
        <button onClick={() => setOpen((v) => !v)} className="flex-1 min-w-0 text-left">
          <span className="block text-sm font-medium text-gray-900 truncate">{title || 'Tanpa tajuk'}</span>
          <span className="block text-xs text-gray-400 truncate">{url || 'Tiada pautan'}</span>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          onClick={() => { const v = !isActive; setIsActive(v); onSave(button.id, title, url, iconName, v); }}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${isActive ? 'bg-emerald-500' : 'bg-gray-200'}`}
          title={isActive ? 'Dipaparkan' : 'Disembunyikan'}
        >
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${isActive ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
        </button>
      </div>
      {open && (
        <div className="px-3.5 pb-3.5 grid sm:grid-cols-[1fr,140px] gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tajuk butang" className={f} />
          <select value={iconName} onChange={(e) => setIconName(e.target.value)} className={f}>
            {Object.keys(ICONS).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" className={`${f} sm:col-span-2`} />
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button onClick={() => { setTitle(button.title); setUrl(button.url); setIconName(button.icon_name); setOpen(false); }} className="h-9 px-3 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50">Batal</button>
            <button onClick={() => onSave(button.id, title, url, iconName, isActive)} disabled={!changed || saving} className="h-9 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40">Simpan</button>
          </div>
        </div>
      )}
    </div>
  );
}
