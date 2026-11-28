import { useState, useEffect } from 'react';
import { User, Mail, Lock, Bell, Trash2, Wallet, Check, ArrowLeft, AlertTriangle, Sun, Moon, SunMoon, Palette, Languages } from 'lucide-react';
import { useThemeMode, ThemeMode, originFrom } from '../lib/theme';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { useNavigate } from 'react-router-dom';

import { tr, getLang, setLang, Lang } from '../lib/i18n';
interface UserPreferences {
  notification_new_prompts: boolean;
  notification_learning_updates: boolean;
  notification_system: boolean;
  theme_preference: string;
  profile_visibility: string;
}

export function AccountSettings() {
  const { user, profile, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [preferences, setPreferences] = useState<UserPreferences>({
    notification_new_prompts: true,
    notification_learning_updates: true,
    notification_system: true,
    theme_preference: 'system',
    profile_visibility: 'public',
  });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [savedLabel, setSavedLabel] = useState('');
  const [themeMode, setThemeMode] = useThemeMode();

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setBio(profile.bio || '');
    }
    fetchPreferences();
    fetchBankDetails();
  }, [profile]);

  async function fetchPreferences() {
    if (!user) return;

    const { data } = await supabase
      .from('user_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (data) {
      setPreferences(data);
    }
  }

  async function fetchBankDetails() {
    if (!user) return;

    const { data } = await supabase
      .from('user_profiles')
      .select('bank_name, bank_account_number, bank_account_name')
      .eq('id', user.id)
      .maybeSingle();

    if (data) {
      setBankName(data.bank_name || '');
      setBankAccountNumber(data.bank_account_number || '');
      setBankAccountName(data.bank_account_name || '');
    }
  }

  async function handleSaveProfile() {
    setLoading(true);
    setSaveSuccess(false);

    const { error } = await updateProfile({
      full_name: fullName,
      bio: bio,
    });

    if (!error) {
      setSavedLabel(tr('Profil disimpan'));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    }

    setLoading(false);
  }

  async function handleSaveBankDetails() {
    if (!user) return;

    setLoading(true);
    setSaveSuccess(false);

    const { error } = await supabase
      .from('user_profiles')
      .update({
        bank_name: bankName,
        bank_account_number: bankAccountNumber,
        bank_account_name: bankAccountName,
      })
      .eq('id', user.id);

    if (!error) {
      setSavedLabel(tr('Butiran bank disimpan'));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    }

    setLoading(false);
  }

  async function handleChangePassword() {
    setPasswordError('');
    setPasswordSuccess(false);

    if (newPassword !== confirmPassword) {
      setPasswordError(tr('Kata laluan tidak sepadan'));
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError(tr('Kata laluan mesti sekurang-kurangnya 6 aksara'));
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      setPasswordError(error.message);
    } else {
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(false), 3000);
    }

    setLoading(false);
  }

  async function handleSavePreferences() {
    if (!user) return;

    setLoading(true);

    await supabase
      .from('user_preferences')
      .update(preferences)
      .eq('user_id', user.id);

    setSavedLabel(tr('Notifikasi disimpan'));
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
    setLoading(false);
  }

  async function handleDeleteAccount() {
    if (!user) return;

    setLoading(true);

    try {
      const { data, error } = await supabase.rpc('delete_user_completely', {
        target_user_id: user.id,
      });

      if (error) throw error;

      if (data?.success) {
        await supabase.auth.signOut();
        navigate('/login');
      } else {
        throw new Error(data?.message || tr('Failed to delete account'));
      }
    } catch (error: any) {
      console.error('Error deleting account:', error);
      setDeleteError(error.message || tr('Gagal memadam akaun. Sila cuba lagi atau hubungi sokongan.'));
    }

    setLoading(false);
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-sm text-gray-500 mb-4">{tr('Sila log masuk untuk buka tetapan.')}</p>
          <button onClick={() => navigate('/login')} className="h-10 px-5 rounded-full bg-gray-900 text-white text-sm font-medium">{tr('Log masuk')}</button>
        </div>
      </div>
    );
  }

  const input =
    'w-full h-11 px-3.5 bg-white border border-gray-200 rounded-xl text-[15px] text-gray-900 placeholder-gray-400 outline-none transition-shadow focus:border-gray-400 focus:ring-4 focus:ring-gray-100';
  const label = 'block text-[13px] font-medium text-gray-700 mb-1.5';
  const saveBtn =
    'inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors disabled:opacity-50';

  const sections = [
    { id: 'profil', label: tr('Profil'), icon: User },
    { id: 'bank', label: tr('Butiran bank'), icon: Wallet },
    { id: 'kata-laluan', label: tr('Kata laluan'), icon: Lock },
    { id: 'paparan', label: tr('Paparan'), icon: Palette },
    { id: 'bahasa', label: tr('Bahasa'), icon: Languages },
    { id: 'notifikasi', label: tr('Notifikasi'), icon: Bell },
    { id: 'akaun', label: tr('Padam akaun'), icon: Trash2 },
  ];
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const Card = ({ id, title, desc, children, footer, danger }: { id: string; title: string; desc: string; children?: React.ReactNode; footer?: React.ReactNode; danger?: boolean }) => (
    <section id={id} className={`scroll-mt-6 rounded-2xl bg-white border ${danger ? 'border-red-100' : 'border-gray-100'}`}>
      <div className="p-5 sm:p-6">
        <h2 className={`text-[15px] font-semibold ${danger ? 'text-red-600' : 'text-gray-900'}`}>{title}</h2>
        <p className="text-[13px] text-gray-500 mt-0.5 mb-5">{desc}</p>
        {children}
      </div>
      {footer && <div className="flex items-center justify-end gap-3 px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-gray-50/60 rounded-b-2xl">{footer}</div>}
    </section>
  );

  const Toggle = ({ checked, onChange, title, desc }: { checked: boolean; onChange: (v: boolean) => void; title: string; desc: string }) => (
    <label className="flex items-center justify-between gap-4 py-3.5 cursor-pointer">
      <span>
        <span className="block text-sm font-medium text-gray-900">{title}</span>
        <span className="block text-[13px] text-gray-500">{desc}</span>
      </span>
      <span className="relative shrink-0">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="block w-10 h-6 rounded-full bg-gray-200 peer-checked:bg-gray-900 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-gray-200" />
        <span className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );

  const initial = (fullName || profile.email || '?').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-gray-50 pb-24 lg:pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <button
          onClick={() => navigate('/profile')}
          className="inline-flex items-center gap-1.5 h-9 pl-2 pr-3 -ml-2 mb-2 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeft size={17} /> {tr('Profil')}
        </button>
        <h1 className="text-2xl sm:text-[28px] font-semibold text-gray-900 tracking-tight">{tr('Tetapan akaun')}</h1>
        <p className="text-sm text-gray-500 mt-1 mb-6 sm:mb-8">{tr('Urus profil, keselamatan dan notifikasi anda.')}</p>

        <div className="grid lg:grid-cols-[200px_minmax(0,1fr)] gap-6 lg:gap-10 items-start">
          {/* Section nav */}
          <nav className="hidden lg:block sticky top-6 space-y-0.5">
            {sections.map((sct) => {
              const Icon = sct.icon;
              return (
                <button
                  key={sct.id}
                  onClick={() => goTo(sct.id)}
                  className={`w-full flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm transition-colors ${sct.id === 'akaun' ? 'text-red-600 hover:bg-red-50' : 'text-gray-600 hover:bg-white hover:text-gray-900'}`}
                >
                  <Icon size={15} strokeWidth={1.75} /> {sct.label}
                </button>
              );
            })}
          </nav>

          <div className="space-y-5 min-w-0">
            {/* Profile */}
            <Card
              id="profil"
              title={tr('Profil')}
              desc={tr('Maklumat yang dipaparkan pada profil anda.')}
              footer={
                <button onClick={handleSaveProfile} disabled={loading} className={saveBtn}>
                  {tr('Simpan profil')}
                </button>
              }
            >
              <div className="flex items-center gap-3.5 mb-6">
                {profile.avatar_url ? (
                  <img src={profile.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover" />
                ) : (
                  <span className="w-12 h-12 rounded-full bg-gray-900 text-white flex items-center justify-center font-semibold">{initial}</span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{fullName || tr('Tanpa nama')}</p>
                  <p className="text-[13px] text-gray-500 truncate">{tr('Tukar gambar di page Profil')}</p>
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <label htmlFor="set-name" className={label}>{tr('Nama penuh')}</label>
                  <input id="set-name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} placeholder={tr('Nama anda')} />
                </div>
                <div>
                  <label htmlFor="set-email" className={label}>{tr('Emel')}</label>
                  <div className="relative">
                    <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                    <input id="set-email" type="email" value={profile.email} disabled className={`${input} pl-9 bg-gray-50 text-gray-500 cursor-not-allowed`} />
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5">{tr('Emel tidak boleh ditukar.')}</p>
                </div>
                <div>
                  <label htmlFor="set-bio" className={label}>{tr('Bio')}</label>
                  <textarea
                    id="set-bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    maxLength={200}
                    className={`${input} h-auto py-3 resize-none`}
                    placeholder={tr('Ceritakan sedikit tentang diri anda')}
                  />
                  <p className="text-xs text-gray-400 mt-1.5 text-right tabular-nums">{bio.length}/200</p>
                </div>
              </div>
            </Card>

            {/* Bank */}
            <Card
              id="bank"
              title={tr('Butiran bank')}
              desc={tr('Untuk terima bayaran sebagai contributor atau affiliate.')}
              footer={
                <button onClick={handleSaveBankDetails} disabled={loading} className={saveBtn}>
                  {tr('Simpan butiran bank')}
                </button>
              }
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="set-acc-name" className={label}>{tr('Nama pemegang akaun')}</label>
                  <input id="set-acc-name" type="text" value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} className={input} placeholder={tr('Nama seperti dalam akaun bank')} />
                </div>
                <div>
                  <label htmlFor="set-bank" className={label}>{tr('Nama bank')}</label>
                  <input id="set-bank" type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} className={input} placeholder="Contoh: Maybank, CIMB" />
                </div>
                <div>
                  <label htmlFor="set-acc-no" className={label}>{tr('No. akaun')}</label>
                  <input id="set-acc-no" type="text" inputMode="numeric" value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} className={`${input} tabular-nums`} placeholder="1234567890" />
                </div>
              </div>
            </Card>

            {/* Password */}
            <Card
              id="kata-laluan"
              title={tr('Kata laluan')}
              desc={tr('Gunakan sekurang-kurangnya 6 aksara.')}
              footer={
                <>
                  {passwordSuccess && <span className="inline-flex items-center gap-1.5 text-[13px] text-emerald-600 mr-auto"><Check size={14} strokeWidth={2.5} /> {tr('Kata laluan ditukar')}</span>}
                  <button onClick={handleChangePassword} disabled={loading || !newPassword} className={saveBtn}>
                    {tr('Tukar kata laluan')}
                  </button>
                </>
              }
            >
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="set-pw" className={label}>{tr('Kata laluan baharu')}</label>
                  <input id="set-pw" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" className={input} placeholder="••••••••" />
                </div>
                <div>
                  <label htmlFor="set-pw2" className={label}>{tr('Sahkan kata laluan')}</label>
                  <input id="set-pw2" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" className={input} placeholder="••••••••" />
                </div>
              </div>
              {passwordError && (
                <p className="mt-3 flex items-center gap-1.5 text-[13px] text-red-600"><AlertTriangle size={14} /> {passwordError}</p>
              )}
            </Card>

            {/* Appearance */}
            <Card id="paparan" title={tr('Paparan')} desc={tr('Mod Auto bertukar gelap dari 7 malam hingga 7 pagi.')}>
              <div role="radiogroup" className="grid grid-cols-3 gap-2.5">
                {([
                  { v: 'auto', label: tr('Auto'), icon: SunMoon },
                  { v: 'light', label: tr('Cerah'), icon: Sun },
                  { v: 'dark', label: tr('Gelap'), icon: Moon },
                ] as { v: ThemeMode; label: string; icon: typeof Sun }[]).map((o) => {
                  const on = themeMode === o.v;
                  const Icon = o.icon;
                  return (
                    <button
                      key={o.v}
                      role="radio"
                      aria-checked={on}
                      onClick={(e) => setThemeMode(o.v, originFrom(e))}
                      className={`flex flex-col items-center justify-center gap-2 h-20 rounded-xl border text-sm transition-colors ${
                        on ? 'border-gray-900 text-gray-900 font-medium ring-1 ring-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      }`}
                    >
                      <Icon size={18} strokeWidth={1.75} />
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Language */}
            <Card id="bahasa" title={tr('Bahasa')} desc={tr('Pilih bahasa paparan.')}>
              <div role="radiogroup" className="grid grid-cols-2 gap-2.5">
                {([{ v: 'ms', label: 'Bahasa Melayu' }, { v: 'en', label: 'English' }] as { v: Lang; label: string }[]).map((o) => {
                  const on = getLang() === o.v;
                  return (
                    <button key={o.v} role="radio" aria-checked={on} onClick={() => !on && setLang(o.v)}
                      className={`flex items-center justify-center gap-2 h-14 rounded-xl border text-sm transition-colors ${
                        on ? 'border-gray-900 text-gray-900 font-medium ring-1 ring-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-300'
                      }`}>
                      <Languages size={16} strokeWidth={1.75} /> {o.label}
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Notifications */}
            <Card
              id="notifikasi"
              title={tr('Notifikasi')}
              desc={tr('Pilih apa yang anda mahu dimaklumkan.')}
              footer={
                <button onClick={handleSavePreferences} disabled={loading} className={saveBtn}>
                  {tr('Simpan notifikasi')}
                </button>
              }
            >
              <div className="divide-y divide-gray-100 -my-3.5">
                <Toggle
                  title={tr('Prompt baharu')}
                  desc={tr('Bila prompt baharu ditambah ke galeri')}
                  checked={preferences.notification_new_prompts}
                  onChange={(v) => setPreferences({ ...preferences, notification_new_prompts: v })}
                />
                <Toggle
                  title={tr('Kemas kini pembelajaran')}
                  desc={tr('Kursus dan pelajaran video baharu')}
                  checked={preferences.notification_learning_updates}
                  onChange={(v) => setPreferences({ ...preferences, notification_learning_updates: v })}
                />
                <Toggle
                  title={tr('Notifikasi sistem')}
                  desc={tr('Akaun, langganan dan keselamatan')}
                  checked={preferences.notification_system}
                  onChange={(v) => setPreferences({ ...preferences, notification_system: v })}
                />
              </div>
            </Card>

            {/* Delete */}
            <Card id="akaun" title={tr('Padam akaun')} desc={tr('Padam akaun dan semua data anda secara kekal. Tindakan ini tidak boleh dibatalkan.')} danger>
              {!showDeleteConfirm ? (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-red-200 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={15} /> {tr('Padam akaun saya')}
                </button>
              ) : (
                <div className="rounded-xl bg-red-50 border border-red-100 p-4">
                  <p className="text-sm text-red-800 mb-3">{tr('Anda pasti? Semua prompt disimpan, board dan progres pembelajaran akan dipadam.')}</p>
                  {deleteError && <p className="text-[13px] text-red-700 mb-3">{deleteError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button onClick={handleDeleteAccount} disabled={loading} className="h-10 px-4 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50">
                      {loading ? 'Memadam...' : tr('Ya, padam kekal')}
                    </button>
                    <button onClick={() => { setShowDeleteConfirm(false); setDeleteError(''); }} className="h-10 px-4 rounded-xl text-sm text-gray-700 hover:bg-white">
                      {tr('Batal')}
                    </button>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>

      {/* Saved toast */}
      <div className={`fixed left-1/2 -translate-x-1/2 bottom-24 lg:bottom-8 z-50 transition duration-300 ${saveSuccess ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'}`}>
        <div className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-gray-900 text-white text-sm shadow-lg">
          <Check size={14} className="text-emerald-400" strokeWidth={3} /> {savedLabel || tr('Disimpan')}
        </div>
      </div>
    </div>
  );
}
