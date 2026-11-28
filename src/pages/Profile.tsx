import { useEffect, useState, memo, useRef } from 'react';
import {
  User, Heart, Settings, LogOut, ChevronRight,
  GraduationCap, Sparkles, Trophy, Award, Mail, BookOpen, Target,
  Star, Crown, Zap, Check, Users, Play, Camera, Upload, X, Clock, Coins,
  Link as LinkIcon, Puzzle, Package, ExternalLink, AlertCircle, CalendarDays,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { uploadProfileImage, validateImageFile, ImageType } from '../utils/profileImageUpload';

import { tr, trf, locale } from '../lib/i18n';
interface CustomButton {
  id: string;
  title: string;
  url: string;
  icon_name: string;
  display_order: number;
  is_active: boolean;
}

export const Profile = memo(function Profile() {
  const navigate = useNavigate();
  const { user, profile, signOut, userTier, tokenBalance } = useAuth();
  const [completedCourses, setCompletedCourses] = useState(0);
  const [totalPromptsCopied, setTotalPromptsCopied] = useState(0);
  const [totalSavedPrompts, setTotalSavedPrompts] = useState(0);
  const [totalBookmarkedVideos, setTotalBookmarkedVideos] = useState(0);
  const [totalLessonsAvailable, setTotalLessonsAvailable] = useState(0);
  const [avgDuration, setAvgDuration] = useState('1m');
  const [totalUsersBookmarked, setTotalUsersBookmarked] = useState(0);
  const [loading, setLoading] = useState(true);
  const [memberSince, setMemberSince] = useState<string>('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingHero, setUploadingHero] = useState(false);
  const [uploadError, setUploadError] = useState<string>('');
  const [uploadSuccess, setUploadSuccess] = useState<string>('');
  const [hasContributorRole, setHasContributorRole] = useState(false);
  const [customButtons, setCustomButtons] = useState<CustomButton[]>([]);
  const [paymentFailed, setPaymentFailed] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const heroInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      fetchUserStats();
    } else {
      setLoading(false);
    }
    loadCustomButtons();
  }, [user]);

  async function fetchUserStats() {
    if (!user) return;

    const [coursesData, promptsData, profileData, savedPromptsData, bookmarkedVideosData, totalLessons, avgDurationData, uniqueUsers, contributorRoleData, subscriptionStatus] = await Promise.all([
      supabase.rpc('get_completed_courses_count', { p_user_id: user.id }),
      supabase
        .from('user_prompt_activity')
        .select('total_copies')
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('user_profiles')
        .select('created_at')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('user_saved_prompts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
      supabase
        .from('user_bookmarks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id),
      supabase
        .from('learning_content')
        .select('id', { count: 'exact', head: true })
        .eq('content_type', 'video'),
      supabase
        .from('learning_content')
        .select('duration_minutes')
        .eq('content_type', 'video')
        .not('duration_minutes', 'is', null),
      supabase
        .from('user_bookmarks')
        .select('user_id', { count: 'exact', head: true }),
      supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'contributor')
        .eq('is_active', true)
        .maybeSingle(),
      supabase
        .from('user_subscriptions')
        .select('status')
        .eq('user_id', user.id)
        .maybeSingle()
    ]);

    setCompletedCourses(Number(coursesData.data) || 0);
    setTotalPromptsCopied(promptsData.data?.total_copies || 0);
    setTotalSavedPrompts(savedPromptsData.count || 0);
    setTotalBookmarkedVideos(bookmarkedVideosData.count || 0);
    setTotalLessonsAvailable(totalLessons.count || 0);
    setTotalUsersBookmarked(uniqueUsers.count || 0);
    setHasContributorRole(!!contributorRoleData.data);
    setPaymentFailed(subscriptionStatus.data?.status === 'expired');

    if (avgDurationData.data && avgDurationData.data.length > 0) {
      const durations = avgDurationData.data.map(d => d.duration_minutes || 0);
      const avg = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
      setAvgDuration(avg > 0 ? `${avg}m` : '1m');
    }

    if (profileData.data?.created_at) {
      const date = new Date(profileData.data.created_at);
      setMemberSince(date.toLocaleDateString(locale, { month: 'short', year: 'numeric' }));
    }

    setLoading(false);
  }

  async function loadCustomButtons() {
    try {
      const { data, error } = await supabase
        .from('custom_profile_buttons')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });

      if (error) throw error;
      setCustomButtons(data || []);
    } catch (error) {
      console.error('Error loading custom buttons:', error);
    }
  }

  function getButtonIcon(iconName: string) {
    const icons: { [key: string]: any } = {
      Link: LinkIcon,
      Puzzle: Puzzle,
      Package: Package,
      Zap: Zap,
      Sparkles: Sparkles,
      Star: Star,
      Crown: Crown,
      Target: Target,
    };
    return icons[iconName] || LinkIcon;
  }

  async function handleSignOut() {
    await signOut();
    navigate('/');
  }

  async function handleImageUpload(file: File, imageType: ImageType) {
    if (!user) return;

    setUploadError('');
    setUploadSuccess('');

    const validation = validateImageFile(file);
    if (!validation.valid) {
      setUploadError(validation.error || tr('Invalid file'));
      return;
    }

    if (imageType === 'avatar') {
      setUploadingAvatar(true);
    } else {
      setUploadingHero(true);
    }

    const result = await uploadProfileImage(file, user.id, imageType);

    if (imageType === 'avatar') {
      setUploadingAvatar(false);
    } else {
      setUploadingHero(false);
    }

    if (result.success) {
      setUploadSuccess(`${imageType === 'avatar' ? 'Profile picture' : 'Hero image'} updated successfully!`);
      setTimeout(() => setUploadSuccess(''), 3000);
      window.location.reload();
    } else {
      setUploadError(result.error || tr('Upload failed'));
      setTimeout(() => setUploadError(''), 5000);
    }
  }

  function handleAvatarClick() {
    if (user && avatarInputRef.current) {
      avatarInputRef.current.click();
    }
  }

  function handleHeroClick() {
    if (user && heroInputRef.current) {
      heroInputRef.current.click();
    }
  }

  function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      handleImageUpload(file, 'avatar');
    }
  }

  function handleHeroChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      handleImageUpload(file, 'hero');
    }
  }

  const isPaid = !!userTier && userTier.tier_slug !== 'free';
  const name = (user && profile?.full_name) || tr('Tetamu');

  const stats = [
    { label: tr('Kursus selesai'), value: completedCourses, icon: GraduationCap },
    { label: tr('Prompt disalin'), value: totalPromptsCopied, icon: BookOpen },
    { label: tr('Prompt disimpan'), value: totalSavedPrompts, icon: Heart },
    { label: tr('Video disimpan'), value: totalBookmarkedVideos, icon: Play },
  ];

  const achievements = [
    { title: tr('Ahli awal'), description: tr('Sertai komuniti PromptGalerix'), icon: Trophy, progress: 100 },
    { title: tr('Pelajar pantas'), description: tr('Selesaikan kursus pertama'), icon: Target, progress: completedCourses > 0 ? 100 : 0 },
    { title: tr('Pakar prompt'), description: 'Salin 50 prompt', icon: Star, progress: Math.min((totalPromptsCopied / 50) * 100, 100) },
    { title: tr('Pengumpul'), description: tr('Simpan 25 prompt kegemaran'), icon: Heart, progress: Math.min((totalSavedPrompts / 25) * 100, 100) },
  ];
  const unlockedCount = achievements.filter((a) => a.progress >= 100).length;

  type Row = { label: string; description: string; icon: typeof User; onClick: () => void; badge?: string };
  const collectionRows: Row[] = [
    { label: tr('Prompt kegemaran'), description: tr('Prompt yang anda simpan'), icon: Heart, onClick: () => navigate('/my-favorites'), badge: String(totalSavedPrompts) },
    { label: tr('Kursus video'), description: trf('{n} pelajaran tersedia', { n: totalLessonsAvailable }), icon: GraduationCap, onClick: () => navigate('/my-video-courses'), badge: String(totalBookmarkedVideos) },
  ];
  const programRows: Row[] = [
    hasContributorRole
      ? { label: tr('Hantar prompt'), description: tr('Dapat RM10 setiap 1,000 salinan prompt anda'), icon: Upload, onClick: () => navigate('/contributor') }
      : { label: tr('Contributor'), description: tr('Kongsi prompt dan dapat ganjaran ikut bilangan salinan'), icon: Users, onClick: () => navigate('/contributor') },
    { label: tr('Affiliate'), description: tr('Dapat 20% bila rujukan anda melanggan'), icon: Coins, onClick: () => navigate('/affiliate') },
  ];
  const accountRows: Row[] = [
    { label: tr('Tetapan akaun'), description: tr('Nama, kata laluan dan pilihan'), icon: Settings, onClick: () => navigate('/settings') },
    { label: tr('Langganan'), description: isPaid ? tr('Urus pakej anda') : tr('Lihat pakej dan harga'), icon: Crown, onClick: () => navigate('/membership') },
  ];

  const Section = ({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) => (
    <section>
      <div className="flex items-center justify-between mb-2.5 px-1">
        <h2 className="text-[13px] font-semibold text-gray-900">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );

  const RowList = ({ rows }: { rows: Row[] }) => (
    <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 overflow-hidden">
      {rows.map((r) => {
        const Icon = r.icon;
        return (
          <button
            key={r.label}
            onClick={r.onClick}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-gray-50 transition-colors focus:outline-none focus-visible:bg-gray-50"
          >
            <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
              <Icon size={17} strokeWidth={1.75} className="text-gray-700" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium text-gray-900">{r.label}</span>
              <span className="block text-xs text-gray-500 truncate">{r.description}</span>
            </span>
            {r.badge !== undefined && (
              <span className="text-xs font-medium text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">{r.badge}</span>
            )}
            <ChevronRight size={16} className="text-gray-300 shrink-0" />
          </button>
        );
      })}
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-gray-200 border-t-gray-900 mb-3"></div>
          <p className="text-gray-500 text-sm">{tr('Memuatkan profil...')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24 lg:pb-10">
      {uploadSuccess && (
        <div className="fixed top-4 right-4 z-50 bg-gray-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-sm">
          <Check size={16} /> {uploadSuccess}
        </div>
      )}
      {uploadError && (
        <div className="fixed top-4 right-4 z-50 bg-red-600 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-sm">
          <X size={16} /> {uploadError}
        </div>
      )}

      <input ref={avatarInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp,image/gif" className="hidden" onChange={handleAvatarChange} />
      <input ref={heroInputRef} type="file" accept="image/jpeg,image/jpg,image/png,image/webp,image/gif" className="hidden" onChange={handleHeroChange} />

      {/* Cover */}
      <div className="relative h-32 sm:h-40 overflow-hidden group bg-gradient-to-br from-gray-100 to-gray-200">
        {profile?.hero_image_url && (
          <img src={profile.hero_image_url} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
        )}
        {user && (
          <button
            onClick={handleHeroClick}
            disabled={uploadingHero}
            className="absolute top-3 right-3 inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/90 text-gray-700 text-xs font-medium shadow-sm hover:bg-white transition opacity-100 lg:opacity-0 lg:group-hover:opacity-100 disabled:opacity-60"
          >
            {uploadingHero ? <span className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-gray-400 border-t-transparent" /> : <Camera size={14} />}
            {tr('Tukar kulit')}
          </button>
        )}
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Identity */}
        <div className="relative -mt-12 sm:-mt-14 mb-6 bg-white rounded-2xl border border-gray-100 p-4 sm:p-6">
          <div className="flex items-end sm:items-center gap-4">
            <div className="relative shrink-0 -mt-12 sm:-mt-16">
              <button
                onClick={handleAvatarClick}
                disabled={uploadingAvatar || !user}
                className="group/avatar relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gray-900 ring-4 ring-white overflow-hidden flex items-center justify-center"
                aria-label={tr('Tukar gambar profil')}
              >
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt={name} className="w-full h-full object-cover" draggable={false} />
                ) : (
                  <span className="text-2xl font-semibold text-white">{name.charAt(0).toUpperCase()}</span>
                )}
                {user && (
                  <span className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                    {uploadingAvatar ? <span className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" /> : <Camera className="text-white" size={18} />}
                  </span>
                )}
              </button>
            </div>

            <div className="flex-1 min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold text-gray-900 truncate">{name}</h1>
              {user && profile?.email && (
                <p className="flex items-center gap-1.5 text-[13px] text-gray-500 truncate">
                  <Mail size={13} className="shrink-0" /> <span className="truncate">{profile.email}</span>
                </p>
              )}
            </div>

            {user && (
              <div className="hidden sm:flex gap-2 shrink-0">
                <button onClick={() => navigate('/settings')} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-gray-200 text-sm text-gray-700 hover:bg-gray-50">
                  <Settings size={15} /> {tr('Edit profil')}
                </button>
              </div>
            )}
          </div>

          {user ? (
            <div className="flex flex-wrap items-center gap-2 mt-4">
              {userTier && (
                <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-amber-50 text-amber-800 text-xs font-medium">
                  <Crown size={13} /> {userTier.tier_name}
                </span>
              )}
              <span className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-medium ${profile?.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                <Award size={13} /> {profile?.status === 'approved' ? tr('Ahli disahkan') : tr('Menunggu kelulusan')}
              </span>
              {memberSince && (
                <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">
                  <CalendarDays size={13} /> {trf('Ahli sejak {date}', { date: memberSince })}
                </span>
              )}
            </div>
          ) : (
            <div className="flex gap-2 mt-4">
              <button onClick={() => navigate('/register')} className="h-10 px-5 rounded-full bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">{tr('Daftar akaun')}</button>
              <button onClick={() => navigate('/login')} className="h-10 px-5 rounded-full border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">{tr('Log masuk')}</button>
            </div>
          )}

          {profile?.bio && <p className="text-sm text-gray-600 mt-4 leading-relaxed max-w-3xl">{profile.bio}</p>}

          {profile?.status === 'pending' && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800">
              <Clock size={15} className="shrink-0" /> {tr('Akaun anda sedang menunggu kelulusan admin. Anda akan terima emel bila diluluskan.')}
            </div>
          )}
          {paymentFailed && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-red-50 px-3 py-2.5 text-[13px] text-red-800">
              <AlertCircle size={15} className="shrink-0" />
              <span className="flex-1 min-w-[180px]">{tr('Pembayaran langganan gagal. Akaun anda telah diturunkan ke pelan Free.')}</span>
              <button onClick={() => navigate('/membership')} className="h-8 px-3 rounded-full bg-red-600 text-white text-xs font-medium hover:bg-red-700">{tr('Sambung langganan')}</button>
            </div>
          )}
        </div>

        {user ? (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
            {/* Main column */}
            <div className="space-y-6 min-w-0 lg:col-start-1 lg:row-start-1">
              <Section title={tr('Statistik')}>
                <div className="grid grid-cols-2 sm:grid-cols-4 bg-white rounded-2xl border border-gray-100 divide-x divide-y sm:divide-y-0 divide-gray-100 overflow-hidden">
                  {stats.map((st) => {
                    const Icon = st.icon;
                    return (
                      <div key={st.label} className="p-4">
                        <Icon size={16} strokeWidth={1.75} className="text-gray-400 mb-2" />
                        <p className="text-xl font-semibold text-gray-900 leading-none">{st.value}</p>
                        <p className="text-xs text-gray-500 mt-1.5">{st.label}</p>
                      </div>
                    );
                  })}
                </div>
              </Section>

              <Section title={tr('Koleksi saya')}>
                <RowList rows={collectionRows} />
              </Section>

              <Section title={tr('Program')}>
                <RowList rows={programRows} />
              </Section>

              {customButtons.length > 0 && (
                <Section title={tr('Plugin prompt')}>
                  <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 overflow-hidden">
                    {customButtons.map((button) => {
                      const ButtonIcon = getButtonIcon(button.icon_name);
                      return (
                        <a
                          key={button.id}
                          href={button.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50 transition-colors"
                        >
                          <span className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
                            <ButtonIcon size={17} strokeWidth={1.75} className="text-gray-700" />
                          </span>
                          <span className="flex-1 min-w-0 text-sm font-medium text-gray-900 truncate">{button.title}</span>
                          <ExternalLink size={15} className="text-gray-300 shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </Section>
              )}

            </div>

            {/* Side column */}
            <div className="space-y-6 min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
              <Section title={tr('Langganan')}>
                <div className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
                        <Crown size={17} className="text-amber-600" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{userTier?.tier_name || 'Free'}</p>
                        <p className="text-xs text-gray-500">{isPaid ? tr('Pakej aktif') : tr('Pakej percuma')}</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-600 bg-gray-100 rounded-full px-2.5 py-1">
                      <Coins size={12} /> {tokenBalance?.balance ?? 0} token
                    </span>
                  </div>

                  <ul className="space-y-2 mb-4">
                    {(isPaid
                      ? [
                          userTier?.save_limit ? trf('{n} simpanan prompt', { n: userTier.save_limit }) : tr('Simpanan prompt tanpa had'),
                          userTier?.upload_limit ? trf('{n} muat naik', { n: userTier.upload_limit }) : tr('Muat naik tanpa had'),
                          userTier?.storage_mb ? trf('{n}MB storan', { n: userTier.storage_mb }) : tr('Storan tanpa had'),
                        ]
                      : [tr('Akses prompt percuma'), tr('Simpan sehingga 10 prompt')]
                    ).map((b) => (
                      <li key={b} className="flex items-center gap-2 text-[13px] text-gray-600">
                        <Check size={14} className="text-emerald-500 shrink-0" strokeWidth={2.5} /> {b}
                      </li>
                    ))}
                  </ul>

                  <button
                    onClick={() => navigate('/membership')}
                    className="w-full h-10 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
                  >
                    {userTier?.tier_slug === 'premium' ? tr('Lihat pakej') : isPaid ? tr('Urus langganan') : tr('Upgrade sekarang')}
                  </button>
                </div>
              </Section>

              <Section title={tr('Pencapaian')} aside={<span className="text-xs text-gray-400">{unlockedCount}/{achievements.length}</span>}>
                <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100">
                  {achievements.map((a) => {
                    const Icon = a.icon;
                    const done = a.progress >= 100;
                    return (
                      <div key={a.title} className="flex items-center gap-3 px-4 py-3">
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${done ? 'bg-amber-50 text-amber-600' : 'bg-gray-50 text-gray-300'}`}>
                          <Icon size={17} strokeWidth={1.75} />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-medium ${done ? 'text-gray-900' : 'text-gray-500'}`}>{a.title}</p>
                          {done ? (
                            <p className="text-xs text-gray-500">{a.description}</p>
                          ) : (
                            <div className="flex items-center gap-2 mt-1">
                              <div className="flex-1 h-1 rounded-full bg-gray-100 overflow-hidden">
                                <div className="h-full bg-gray-900 rounded-full" style={{ width: `${a.progress}%` }} />
                              </div>
                              <span className="text-[11px] text-gray-400 whitespace-nowrap">{Math.round(a.progress)}%</span>
                            </div>
                          )}
                        </div>
                        {done && <Check size={16} className="text-emerald-500 shrink-0" strokeWidth={2.5} />}
                      </div>
                    );
                  })}
                </div>
              </Section>
            </div>

            {/* Account (last on mobile, under the main column on desktop) */}
            <div className="min-w-0 lg:col-start-1 lg:row-start-2">
                <Section title={tr('Akaun')}>
                  <div className="space-y-2.5">
                    <RowList rows={accountRows} />
                    <button
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-3 px-4 py-3.5 bg-white rounded-2xl border border-gray-100 text-left text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <span className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                        <LogOut size={17} strokeWidth={1.75} />
                      </span>
                      {tr('Log keluar')}
                    </button>
                  </div>
                </Section>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <span className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <Sparkles className="text-gray-700" size={22} />
            </span>
            <h2 className="text-lg font-semibold text-gray-900 mb-1.5">{tr('Sertai PromptGalerix')}</h2>
            <p className="text-sm text-gray-500 mb-5 max-w-md mx-auto">
              {tr('Akses ribuan prompt AI, kursus video dan kandungan eksklusif. Daftar percuma sekarang.')}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button onClick={() => navigate('/register')} className="h-10 px-5 rounded-full bg-gray-900 text-white text-sm font-medium hover:bg-gray-800">{tr('Daftar akaun')}</button>
              <button onClick={() => navigate('/login')} className="h-10 px-5 rounded-full border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">{tr('Log masuk')}</button>
            </div>
          </div>
        )}

        <p className="text-center text-gray-300 text-xs py-8">PromptGalerix v1.0.0</p>
      </div>
    </div>
  );
});
