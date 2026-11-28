import { useEffect, useState, memo, useCallback } from 'react';
import {
  GraduationCap, BookOpen, Play, Clock, CheckCircle2, Lock,
  Sparkles, Bookmark, BookMarked, Award, Search, X, ChevronRight, ArrowRight,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { VideoDetailModal } from '../components/VideoDetailModal';

import { tr, trf } from '../lib/i18n';
import { useNavigate } from 'react-router-dom';
import { canAccess, tierName, requiredSlug } from '../lib/tierAccess';
import { setPendingPlan } from '../lib/planCheckout';
interface LearningContent {
  id: string;
  title: string;
  description: string;
  content: string;
  category: string;
  icon_type: 'book' | 'lightbulb' | 'sparkles';
  order_index: number;
  created_at: string;
  video_url?: string;
  video_thumbnail_url?: string;
  duration_minutes?: number;
  difficulty_level?: string;
  is_locked?: boolean;
  required_tier?: string | null;
  series_id?: string;
}

interface UserProgress {
  learning_content_id: string;
  watch_percentage: number;
  is_completed: boolean;
}

const LEVEL_META: Record<string, { label: string; dot: string; soft: string; text: string }> = {
  beginner:     { label: tr('Asas'),        dot: 'bg-emerald-500', soft: 'bg-emerald-50', text: 'text-emerald-700' },
  intermediate: { label: tr('Pertengahan'), dot: 'bg-blue-500',    soft: 'bg-blue-50',    text: 'text-blue-700' },
  advanced:     { label: tr('Lanjutan'),    dot: 'bg-rose-500',    soft: 'bg-rose-50',    text: 'text-rose-700' },
};

function levelMeta(category: string) {
  const key = category.toLowerCase();
  return LEVEL_META[key] || { label: category, dot: 'bg-gray-400', soft: 'bg-gray-100', text: 'text-gray-700' };
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 p-3 rounded-2xl bg-white border border-gray-100 animate-pulse">
      <div className="w-8 h-8 rounded-full bg-gray-100" />
      <div className="w-28 sm:w-36 aspect-video rounded-xl bg-gray-100" />
      <div className="flex-1 space-y-2">
        <div className="h-3.5 w-2/3 bg-gray-100 rounded" />
        <div className="h-3 w-1/3 bg-gray-100 rounded" />
      </div>
    </div>
  );
}

type LessonStatus = 'done' | 'progress' | 'locked' | 'todo';

/* ── One lesson in the learning path ── */
function LessonRow({
  course, index, status, progress, isBookmarked, isNext, onOpen, onToggleBookmark,
}: {
  course: LearningContent;
  index: number;
  status: LessonStatus;
  progress: number;
  isBookmarked: boolean;
  isNext: boolean;
  onOpen: () => void;
  onToggleBookmark: (e: React.MouseEvent) => void;
}) {
  const img = course.video_thumbnail_url || '';

  const marker =
    status === 'done' ? (
      <span className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center">
        <CheckCircle2 size={16} strokeWidth={2.5} />
      </span>
    ) : status === 'locked' ? (
      <span className="w-8 h-8 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center">
        <Lock size={14} />
      </span>
    ) : (
      <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
        isNext || status === 'progress' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-500'
      }`}>
        {index}
      </span>
    );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      className={`group relative flex items-center gap-3.5 sm:gap-4 px-4 py-4 sm:p-3 sm:rounded-2xl sm:bg-white sm:border transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-300 active:bg-gray-50 ${
        isNext ? 'bg-gray-50/80 sm:bg-white sm:border-gray-900/80 sm:shadow-sm' : 'sm:border-gray-100 sm:hover:border-gray-200 sm:hover:shadow-sm'
      }`}
    >
      <div className="shrink-0 hidden sm:block">{marker}</div>

      {/* thumbnail */}
      <div className="relative shrink-0 w-14 h-14 sm:w-40 sm:h-auto sm:aspect-video rounded-xl overflow-hidden bg-gray-100">
        {img ? (
          <img src={img} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-gray-300">
            <BookOpen size={22} />
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="w-8 h-8 rounded-full bg-white/90 flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition-opacity">
            {status === 'locked' ? <Lock size={13} className="text-gray-700" /> : <Play size={13} className="text-gray-900 ml-0.5" fill="currentColor" />}
          </span>
        </div>
        {status === 'done' && (
          <span className="sm:hidden absolute inset-0 bg-emerald-500/80 flex items-center justify-center">
            <CheckCircle2 size={20} className="text-white" strokeWidth={2.5} />
          </span>
        )}
        {status === 'locked' && (
          <span className="sm:hidden absolute inset-0 bg-black/45 flex items-center justify-center">
            <Lock size={16} className="text-white" />
          </span>
        )}
        {status === 'progress' && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-black/20">
            <div className="h-full bg-blue-500" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>

      {/* text */}
      <div className="flex-1 min-w-0">
        <div className="hidden sm:flex items-center gap-1.5 mb-0.5 min-h-[18px]">
          {isNext && (
            <span className="text-[11px] font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded-full">{tr('Seterusnya')}</span>
          )}
          {status === 'locked' && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full"><Lock size={10} /> {tierName(course.required_tier)}</span>
          )}
        </div>
        <h3 className="text-[15px] font-medium sm:font-semibold text-gray-900 leading-snug line-clamp-2">{course.title}</h3>
        {course.description && (
          <p className="hidden sm:block text-[13px] text-gray-500 leading-snug line-clamp-1 mt-0.5">{course.description}</p>
        )}
        <div className="flex items-center gap-2 mt-1 sm:mt-1.5 text-xs text-gray-400">
          <span className="sm:hidden whitespace-nowrap">{trf('Pelajaran {n}', { n: index })}</span>
          <span className="sm:hidden text-gray-300">·</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Clock size={12} className="hidden sm:block" /> {course.duration_minutes || 30} min
          </span>
          {isNext && status !== 'progress' && <span className="sm:hidden text-gray-900 font-medium">{tr('· Seterusnya')}</span>}
          {status === 'locked' && <span className="sm:hidden text-amber-600 font-medium">· {tierName(course.required_tier)}</span>}
          {status === 'done' && <span className="hidden sm:inline text-emerald-600 font-medium">{tr('Selesai')}</span>}
          {status === 'progress' && <span className="text-blue-600 font-medium"><span className="sm:hidden">· </span>{Math.round(progress)}%<span className="hidden sm:inline"> {tr('ditonton')}</span></span>}
        </div>
      </div>

      {/* actions */}
      <div className="shrink-0 flex items-center gap-1">
        <button
          onClick={onToggleBookmark}
          className="w-9 h-9 -mr-2 sm:mr-0 rounded-full flex items-center justify-center text-gray-300 sm:text-gray-400 hover:bg-gray-100 hover:text-gray-900 transition-colors"
          aria-label={isBookmarked ? tr('Buang dari simpanan') : tr('Simpan pelajaran')}
        >
          {isBookmarked ? <BookMarked size={16} className="text-gray-900" /> : <Bookmark size={16} />}
        </button>
        <ChevronRight size={18} className="hidden sm:block text-gray-300 group-hover:text-gray-500 transition-colors" />
      </div>
    </div>
  );
}

export const Learning = memo(function Learning() {
  const { user, userTier } = useAuth();
  const navigate = useNavigate();
  const [learningContent, setLearningContent] = useState<LearningContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedContent, setSelectedContent] = useState<LearningContent | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [userProgress, setUserProgress] = useState<Map<string, number>>(new Map());
  const [activeTab, setActiveTab] = useState<'explore' | 'inprogress' | 'saved' | 'completed'>('explore');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dbCategories, setDbCategories] = useState<string[]>([]);

  const fetchLearningContent = useCallback(async () => {
    const { data } = await supabase
      .from('learning_content')
      .select('*')
      .order('order_index', { ascending: true });
    if (data) setLearningContent(data);
    setLoading(false);
  }, []);

  const fetchCategories = useCallback(async () => {
    const { data } = await supabase
      .from('learning_categories')
      .select('name')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    if (data) setDbCategories(data.map(c => c.name));
  }, []);

  useEffect(() => {
    fetchLearningContent();
    fetchCategories();
    if (user) {
      fetchUserProgress();
      fetchUserBookmarks();
    }
  }, [user, fetchLearningContent, fetchCategories]);

  useEffect(() => {
    const channel = supabase
      .channel('learning-content-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'learning_content' }, fetchLearningContent)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchLearningContent]);

  async function fetchUserProgress() {
    if (!user) return;
    const { data } = await supabase
      .from('user_learning_progress')
      .select('learning_content_id, watch_percentage, is_completed')
      .eq('user_id', user.id);
    if (data) {
      const completed = new Set<string>();
      const progress = new Map<string, number>();
      data.forEach((p: UserProgress) => {
        if (p.is_completed) completed.add(p.learning_content_id);
        progress.set(p.learning_content_id, p.watch_percentage);
      });
      setCompletedIds(completed);
      setUserProgress(progress);
    }
  }

  async function fetchUserBookmarks() {
    if (!user) return;
    const { data } = await supabase
      .from('user_bookmarks')
      .select('learning_content_id')
      .eq('user_id', user.id);
    if (data) setBookmarkedIds(new Set(data.map((b) => b.learning_content_id)));
  }

  async function toggleBookmark(contentId: string, e?: React.MouseEvent) {
    if (e) e.stopPropagation();
    if (!user) return;
    const isBookmarked = bookmarkedIds.has(contentId);
    if (isBookmarked) {
      await supabase.from('user_bookmarks').delete().eq('user_id', user.id).eq('learning_content_id', contentId);
      setBookmarkedIds((prev) => { const next = new Set(prev); next.delete(contentId); return next; });
    } else {
      if ((!userTier || userTier.tier_slug === 'free') && bookmarkedIds.size >= 10) {
        alert(tr('Free members can only bookmark up to 10 videos. Upgrade to Pro or Premium for unlimited bookmarks!'));
        return;
      }
      await supabase.from('user_bookmarks').insert({ user_id: user.id, learning_content_id: contentId });
      setBookmarkedIds((prev) => new Set([...prev, contentId]));
    }
  }

  async function markAsCompleted(contentId: string) {
    if (!user) return;
    await supabase.rpc('upsert_learning_progress', {
      p_user_id: user.id,
      p_learning_content_id: contentId,
      p_watch_percentage: 100,
      p_is_completed: true,
    });
    setCompletedIds((prev) => new Set([...prev, contentId]));
    setUserProgress((prev) => new Map(prev).set(contentId, 100));
  }

  const inProgressCourses = learningContent.filter((c) => {
    if (!user) return false;
    const p = userProgress.get(c.id) || 0;
    return p > 0 && p < 100;
  });
  const savedCourses = learningContent.filter((c) => bookmarkedIds.has(c.id));
  const completedCourses = learningContent.filter((c) => completedIds.has(c.id));

  const baseCourses =
    activeTab === 'explore'    ? learningContent :
    activeTab === 'inprogress' ? inProgressCourses :
    activeTab === 'saved'      ? savedCourses :
    completedCourses;

  const uniqueCategories = dbCategories.length > 0
    ? dbCategories.map(c => c.toLowerCase())
    : Array.from(new Set(learningContent.map((c) => c.category.toLowerCase()))).sort();

  const categoryFiltered = categoryFilter === 'all'
    ? baseCourses
    : baseCourses.filter((c) => c.category.toLowerCase() === categoryFilter);

  const displayedCourses = searchQuery.trim()
    ? categoryFiltered.filter((c) =>
        c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.category.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : categoryFiltered;

  const isPaid = !!userTier && userTier.tier_slug !== 'free';
  const statusOf = (c: LearningContent): LessonStatus => {
    if (c.is_locked && !canAccess(userTier?.tier_slug, c.is_locked, c.required_tier)) return 'locked';
    if (completedIds.has(c.id)) return 'done';
    if ((userProgress.get(c.id) || 0) > 0) return 'progress';
    return 'todo';
  };

  // The lesson a learner should open next: first in progress, else first not yet done & unlocked
  const nextLesson =
    learningContent.find((c) => statusOf(c) === 'progress') ||
    learningContent.find((c) => statusOf(c) === 'todo') ||
    null;

  // Locked for this user: offer the upgrade instead of opening the lesson
  const [upgradeFor, setUpgradeFor] = useState<LearningContent | null>(null);
  const openLesson = (c: LearningContent) => {
    if (statusOf(c) === 'locked') setUpgradeFor(c);
    else setSelectedContent(c);
  };
  const goUpgrade = (slug: string) => {
    setUpgradeFor(null);
    if (user) navigate(`/membership?checkout=${encodeURIComponent(slug)}`);
    else { setPendingPlan(slug); navigate(`/login?plan=${encodeURIComponent(slug)}`); }
  };

  const TABS = [
    { key: 'explore',    label: tr('Semua'), count: learningContent.length },
    { key: 'inprogress', label: tr('Belajar'),  count: inProgressCourses.length },
    { key: 'saved',      label: tr('Disimpan'),        count: savedCourses.length },
    { key: 'completed',  label: tr('Selesai'),         count: completedCourses.length },
  ] as const;

  const EMPTY_MESSAGES: Record<typeof activeTab, { icon: React.ReactNode; title: string; sub: string }> = {
    explore:    { icon: <BookOpen size={28} className="text-gray-300" />, title: tr('Tiada pelajaran dijumpai'),   sub: tr('Cuba carian atau tahap lain') },
    inprogress: { icon: <Play size={28} className="text-gray-300" />,     title: tr('Belum ada pelajaran dimulakan'), sub: tr('Buka mana-mana pelajaran untuk mula belajar') },
    saved:      { icon: <Bookmark size={28} className="text-gray-300" />, title: tr('Tiada pelajaran disimpan'),   sub: tr('Tekan ikon simpan pada pelajaran untuk tonton kemudian') },
    completed:  { icon: <Award size={28} className="text-gray-300" />,   title: tr('Belum ada pelajaran selesai'), sub: tr('Tanda pelajaran sebagai selesai selepas menonton') },
  };

  const completionRate = learningContent.length > 0
    ? Math.round((completedCourses.length / learningContent.length) * 100)
    : 0;
  const totalMinutes = learningContent.reduce((n, c) => n + (c.duration_minutes || 30), 0);

  // Group the displayed lessons by level, keeping the path order
  const levelOrder = uniqueCategories.length > 0 ? uniqueCategories : ['beginner', 'intermediate', 'advanced'];
  const groups = [
    ...levelOrder,
    ...Array.from(new Set(displayedCourses.map((c) => c.category.toLowerCase()))).filter((k) => !levelOrder.includes(k)),
  ]
    .map((key) => ({ key, items: displayedCourses.filter((c) => c.category.toLowerCase() === key) }))
    .filter((g) => g.items.length > 0);

  // Lesson numbers follow the full path, not the filtered list
  const lessonNumber = new Map(learningContent.map((c, i) => [c.id, i + 1]));

  const ProgressCard = (
    <div className="rounded-2xl bg-white border border-gray-100 p-4 lg:p-5">
      <div className="flex items-center justify-between mb-2.5">
        <p className="text-sm font-semibold text-gray-900">{tr('Progres anda')}</p>
        <span className="text-sm font-semibold text-gray-900">{completionRate}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden mb-2.5">
        <div className="h-full rounded-full bg-emerald-500 transition" style={{ width: `${completionRate}%` }} />
      </div>
      <p className="text-xs lg:text-[13px] text-gray-500 mb-4">
        {trf('{done} daripada {total} pelajaran selesai · {hours} jam kandungan', { done: completedCourses.length, total: learningContent.length, hours: Math.round(totalMinutes / 60 * 10) / 10 })}
      </p>

      {nextLesson ? (
        <button
          onClick={() => openLesson(nextLesson)}
          className="w-full text-left rounded-xl bg-gray-900 hover:bg-gray-800 transition-colors px-3.5 py-3 text-white"
        >
          <span className="block text-[11px] font-medium text-gray-400 mb-1">
            {statusOf(nextLesson) === 'progress' ? tr('Sambung pelajaran') : tr('Mula pelajaran seterusnya')}
          </span>
          <span className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold leading-snug line-clamp-1 lg:line-clamp-2">
              {lessonNumber.get(nextLesson.id)}. {nextLesson.title}
            </span>
            <ArrowRight size={16} className="shrink-0" />
          </span>
        </button>
      ) : learningContent.length > 0 ? (
        <div className="rounded-xl bg-emerald-50 p-3.5 text-sm text-emerald-800 flex items-center gap-2">
          <Award size={16} /> {isPaid ? tr('Tahniah! Semua pelajaran selesai.') : tr('Pelajaran percuma selesai. Upgrade untuk buka pelajaran Pro.')}
        </div>
      ) : null}
    </div>
  );

  const HowTo = (
    <div className="rounded-2xl bg-white border border-gray-100 p-5">
      <p className="text-sm font-semibold text-gray-900 mb-3">{tr('Cara belajar di sini')}</p>
      <ol className="space-y-2.5 text-[13px] text-gray-500">
        {[
          tr('Ikut pelajaran mengikut nombor, bermula dari tahap Asas.'),
          tr('Tonton video, kemudian tanda sebagai selesai.'),
          tr('Simpan pelajaran yang anda mahu ulang kaji.'),
        ].map((t, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="w-5 h-5 shrink-0 rounded-full bg-gray-100 text-gray-600 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
            <span className="leading-snug">{t}</span>
          </li>
        ))}
      </ol>
    </div>
  );

  return (
    <div className="min-h-full pb-24 lg:pb-8 bg-gray-50">

      {/* ── Header ── */}
      <div className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gray-900 flex items-center justify-center">
              <GraduationCap size={16} className="text-white" strokeWidth={2.25} />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-[15px] font-semibold text-gray-900 leading-none">{tr('E-Learning')}</h1>
              <p className="text-xs text-gray-400 leading-none mt-1">{trf('{n} pelajaran', { n: learningContent.length })}</p>
            </div>
          </div>

          <div className="flex-1 max-w-md ml-auto relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={15} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Cari pelajaran...')}
              autoComplete="off"
              className="w-full pl-9 pr-8 py-2 bg-gray-100 rounded-full text-sm text-gray-900 placeholder-gray-400 outline-none focus:bg-white focus:ring-2 focus:ring-gray-200 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700"
                type="button"
                aria-label={tr('Kosongkan carian')}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* tabs: minimal segmented control */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-3">
          <div role="tablist" className="grid grid-cols-4 sm:inline-grid sm:auto-cols-fr sm:grid-flow-col p-1 rounded-full bg-gray-100">
            {TABS.map((t) => {
              const isActive = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => { setActiveTab(t.key); setCategoryFilter('all'); }}
                  className={`h-8 sm:px-5 rounded-full text-[13px] whitespace-nowrap transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gray-300 ${
                    isActive ? 'bg-white text-gray-900 font-medium shadow-sm' : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {t.label}
                  {t.count > 0 && (
                    <span className={`ml-1 text-[11px] ${isActive ? 'text-gray-400' : 'text-gray-400/80'}`}>{t.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-8 grid lg:grid-cols-[minmax(0,1fr)_300px] gap-7 sm:gap-6 items-start">

        {/* side column (top on mobile) */}
        <aside className="space-y-4 lg:order-2 lg:sticky lg:top-28">
          {user && ProgressCard}
          <div className="hidden lg:block">{HowTo}</div>
        </aside>

        {/* learning path */}
        <div className="min-w-0 lg:order-1">
          {/* level filter */}
          {uniqueCategories.length > 1 && (
            <div className="hidden sm:flex gap-2 mb-5 overflow-x-auto scrollbar-hide">
              {['all', ...uniqueCategories].map((cat) => {
                const isActive = categoryFilter === cat;
                const meta = cat === 'all' ? null : levelMeta(cat);
                return (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={`inline-flex items-center gap-1.5 sm:gap-2 h-8 px-3 sm:px-3.5 rounded-full text-xs sm:text-[13px] font-medium whitespace-nowrap border transition-colors shrink-0 ${
                      isActive ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {meta && <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />}
                    {cat === 'all' ? tr('Semua tahap') : meta!.label}
                  </button>
                );
              })}
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
            </div>
          ) : groups.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
              <div className="w-14 h-14 mx-auto mb-3 bg-gray-50 rounded-2xl flex items-center justify-center">
                {EMPTY_MESSAGES[activeTab].icon}
              </div>
              <h3 className="text-sm font-semibold text-gray-800 mb-1">{EMPTY_MESSAGES[activeTab].title}</h3>
              <p className="text-gray-500 text-[13px]">{EMPTY_MESSAGES[activeTab].sub}</p>
            </div>
          ) : (
            <div className="space-y-9 sm:space-y-8">
              {groups.map((g, gi) => {
                const meta = levelMeta(g.key);
                const doneInGroup = g.items.filter((c) => completedIds.has(c.id)).length;
                const mins = g.items.reduce((n, c) => n + (c.duration_minutes || 30), 0);
                return (
                  <section key={g.key}>
                    <div className="flex items-end justify-between gap-3 mb-3.5 px-1 sm:px-0">
                      <div>
                        <p className="text-[11px] sm:text-xs font-medium text-gray-400 mb-1">{trf('Tahap {n}', { n: levelOrder.indexOf(g.key) >= 0 ? levelOrder.indexOf(g.key) + 1 : gi + 1 })}</p>
                        <h2 className="flex items-center gap-2 text-base sm:text-lg font-semibold text-gray-900 leading-none">
                          <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </h2>
                      </div>
                      <p className="text-xs text-gray-400 whitespace-nowrap">
                        {user ? trf('{done}/{total} selesai · ', { done: doneInGroup, total: g.items.length }) : trf('{n} pelajaran · ', { n: g.items.length })}{mins} min
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100 overflow-hidden sm:bg-transparent sm:border-0 sm:rounded-none sm:divide-y-0 sm:overflow-visible sm:space-y-2.5">
                      {g.items.map((course) => (
                        <LessonRow
                          key={course.id}
                          course={course}
                          index={lessonNumber.get(course.id) || 0}
                          status={statusOf(course)}
                          progress={userProgress.get(course.id) || 0}
                          isBookmarked={bookmarkedIds.has(course.id)}
                          isNext={!!user && nextLesson?.id === course.id}
                          onOpen={() => openLesson(course)}
                          onToggleBookmark={(e) => toggleBookmark(course.id, e)}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}

              <div className="hidden sm:flex items-center gap-3 rounded-2xl border border-dashed border-gray-200 p-4 text-[13px] text-gray-500">
                <Sparkles size={16} className="text-gray-400 shrink-0" />
                {tr('Pelajaran baharu tentang AI prompting dan workflow kreatif sedang disiapkan.')}
              </div>
            </div>
          )}

          <details className="lg:hidden mt-5 group rounded-2xl bg-white border border-gray-100">
            <summary className="flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-700 cursor-pointer list-none">
              {tr('Cara belajar di sini')}
              <ChevronRight size={16} className="text-gray-400 transition-transform group-open:rotate-90" />
            </summary>
            <ol className="px-4 pb-4 space-y-2.5 text-[13px] text-gray-500">
              {[tr('Ikut pelajaran mengikut nombor, bermula dari tahap Asas.'), tr('Tonton video, kemudian tanda sebagai selesai.'), tr('Simpan pelajaran yang anda mahu ulang kaji.')].map((t, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="w-5 h-5 shrink-0 rounded-full bg-gray-100 text-gray-600 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
                  <span className="leading-snug">{t}</span>
                </li>
              ))}
            </ol>
          </details>
        </div>
      </div>

      {upgradeFor && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setUpgradeFor(null)} />
          <div className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
            {upgradeFor.video_thumbnail_url && (
              <div className="relative aspect-video bg-gray-100">
                <img src={upgradeFor.video_thumbnail_url} alt="" className="w-full h-full object-cover blur-[2px] scale-105" />
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  <span className="w-12 h-12 rounded-full bg-white/95 text-gray-900 flex items-center justify-center shadow-lg"><Lock size={20} /></span>
                </div>
              </div>
            )}
            <div className="p-6">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full mb-3">
                <Lock size={10} /> {trf('Untuk ahli {plan}', { plan: tierName(upgradeFor.required_tier) })}
              </span>
              <h3 className="text-lg font-semibold text-gray-900 leading-snug">{upgradeFor.title}</h3>
              <p className="mt-1.5 text-sm text-gray-500 leading-relaxed">
                {trf('Pelajaran ini dibuka untuk pakej {plan}. Upgrade untuk tonton pelajaran ini dan semua kandungan {plan}.', { plan: tierName(upgradeFor.required_tier) })}
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <button onClick={() => goUpgrade(requiredSlug(upgradeFor.required_tier))} className="h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800">
                  {trf('Upgrade ke {plan}', { plan: tierName(upgradeFor.required_tier) })}
                </button>
                <button onClick={() => { setUpgradeFor(null); navigate('/membership'); }} className="h-11 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100">
                  {tr('Lihat semua pakej')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedContent && (
        <VideoDetailModal
          id={selectedContent.id}
          title={selectedContent.title}
          description={selectedContent.description}
          content={selectedContent.content}
          videoUrl={selectedContent.video_url}
          thumbnailUrl={selectedContent.video_thumbnail_url}
          duration={selectedContent.duration_minutes}
          difficulty={selectedContent.difficulty_level}
          category={selectedContent.category}
          isCompleted={completedIds.has(selectedContent.id)}
          isBookmarked={bookmarkedIds.has(selectedContent.id)}
          onClose={() => setSelectedContent(null)}
          onMarkComplete={user ? () => markAsCompleted(selectedContent.id) : undefined}
          onToggleBookmark={user ? () => toggleBookmark(selectedContent.id) : undefined}
        />
      )}
    </div>
  );
});
